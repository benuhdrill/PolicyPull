import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveDataSources } from "@/lib/pdf-fill";
import { TemplateFieldDefinition } from "@/types/templates";
import { z } from "zod";

const schema = z.object({ carrierFormId: z.string() });

// POST /api/forms/[caseId]/autofill
// Returns each template field with its resolved value and confidence level.
// Used by FormAutofillModal to display pre-filled values for agent review.

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: caseId } = await params;
    const user = await requireSessionUser();
    const { carrierFormId } = schema.parse(await req.json());

    const [caseRecord, carrierForm] = await Promise.all([
      db.case.findFirst({
        where: { id: caseId, agencyId: user.agencyId },
        include: {
          client: true,
          carrier: { select: { name: true } },
          agent: { select: { firstName: true, lastName: true, email: true, npn: true } },
        },
      }),
      db.carrierForm.findUnique({ where: { id: carrierFormId } }),
    ]);

    if (!caseRecord) return NextResponse.json({ error: "Case not found" }, { status: 404 });
    if (!carrierForm) return NextResponse.json({ error: "Form template not found" }, { status: 404 });

    // Parse template field definitions
    let templateFields: TemplateFieldDefinition[] = [];
    try {
      const parsed = JSON.parse(carrierForm.templateJson);
      templateFields = Array.isArray(parsed) ? parsed : [];
    } catch {}

    // Resolve all data sources to concrete values (decrypts PII)
    const resolved = resolveDataSources({
      client: caseRecord.client,
      case: {
        caseNumber: caseRecord.caseNumber,
        existingPolicyNumber: caseRecord.existingPolicyNumber,
        existingPolicyType: caseRecord.existingPolicyType,
        existingPolicyAmount: caseRecord.existingPolicyAmount,
        newPolicyNumber: caseRecord.newPolicyNumber,
        newCarrierName: caseRecord.newCarrierName,
        effectiveDate: caseRecord.effectiveDate,
      },
      carrier: caseRecord.carrier,
      agent: caseRecord.agent,
    });

    // Determine confidence level per field
    // Fields sourced from encrypted records (SSN, DOB, banking) that are present = high confidence.
    // Fields sourced from case data that's present = high confidence.
    // Signature fields are always "manual" (must be signed in-person).
    // Missing optional fields = empty.
    const HIGH_CONFIDENCE_SOURCES = new Set([
      "client.fullName", "client.firstName", "client.lastName",
      "client.email", "client.phone", "client.dateOfBirth",
      "client.ssn", "client.ssnLast4", "client.address",
      "client.addressLine1", "client.city", "client.state", "client.zip", "client.fullAddress",
      "policy.existingPolicyNumber", "policy.existingPolicyType", "policy.existingPolicyAmount",
      "policy.carrierName", "policy.newPolicyNumber", "policy.newCarrierName",
      "banking.bankName", "banking.routingNumber", "banking.accountNumber", "banking.accountType",
      "agent.fullName", "agent.firstName", "agent.lastName", "agent.npn", "agent.email",
      "case.caseNumber", "case.effectiveDate", "case.today",
    ]);

    const MANUAL_SOURCES = new Set([
      "signature.clientSignature", "signature.clientInitials", "signature.date",
    ]);

    const fields = templateFields.map((field) => {
      const value = resolved[field.dataSource] ?? "";
      const isSignature = MANUAL_SOURCES.has(field.dataSource);

      let confidence: "high" | "medium" | "low" | "empty" | "manual";
      if (isSignature) {
        confidence = "manual";
      } else if (!value) {
        confidence = "empty";
      } else if (HIGH_CONFIDENCE_SOURCES.has(field.dataSource)) {
        confidence = "high";
      } else {
        confidence = "medium";
      }

      return {
        id: field.id,
        label: field.label,
        dataSource: field.dataSource,
        fieldType: field.fieldType,
        required: field.required,
        value,
        confidence,
      };
    });

    return NextResponse.json({ fields, carrierFormId, pdfType: carrierForm.pdfType });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[Autofill]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
