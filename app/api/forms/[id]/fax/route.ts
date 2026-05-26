import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, canApproveForms, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendFax, getFaxStatus, FaxError } from "@/lib/fax";
import { fillCarrierForm, resolveDataSources } from "@/lib/pdf-fill";
import { writeAuditLog } from "@/lib/audit";
import { getDownloadPresignedUrl } from "@/lib/s3";
import type { TemplateFieldDefinition } from "@/types/templates";

// POST /api/forms/[submissionId]/fax — Initiate a fax send
// GET  /api/forms/[submissionId]/fax — Poll fax status

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: submissionId } = await params;
    const user = await requireSessionUser();
    if (!canApproveForms(user)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const overrideFaxNumber: string | undefined = body.faxNumber;

    const submission = await db.formSubmission.findFirst({
      where: { id: submissionId },
      include: {
        carrierForm: true,
        case: {
          include: {
            client: true,
            carrier: true,
            agent: { select: { firstName: true, lastName: true, email: true, npn: true } },
          },
        },
      },
    });

    if (!submission || submission.case.agencyId !== user.agencyId) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    if (submission.status !== "APPROVED") {
      return NextResponse.json(
        { error: "Form must be approved before faxing" },
        { status: 422 }
      );
    }

    const faxNumber = overrideFaxNumber ?? submission.case.carrier?.faxNumber ?? null;
    if (!faxNumber) {
      return NextResponse.json(
        { error: "No fax number on file for this carrier. Please provide one." },
        { status: 422 }
      );
    }

    // Build the filled PDF
    const pdfBytes = await buildFilledPdf(submission);

    const result = await sendFax({
      toNumber: faxNumber,
      subject: `Policy Surrender — ${submission.case.caseNumber}`,
      pdfBytes,
    });

    // Update submission with fax tracking info
    await db.formSubmission.update({
      where: { id: submissionId },
      data: {
        faxId: result.faxId,
        faxNumber,
        faxStatus: result.status,
        faxedAt: new Date(),
        status: result.status === "sent" || result.status === "queued" ? "SUBMITTED" : undefined,
        submittedAt: result.status === "sent" || result.status === "queued" ? new Date() : undefined,
      },
    });

    // Update case status if not already past SUBMITTED
    if (["AGENT_APPROVED", "READY_FOR_REVIEW"].includes(submission.case.status)) {
      await db.case.update({
        where: { id: submission.caseId },
        data: { status: "SUBMITTED", submittedAt: new Date() },
      });

      await db.caseEvent.create({
        data: {
          caseId: submission.caseId,
          actorId: user.id,
          eventType: "form_faxed",
          title: "Form faxed to carrier",
          description: `Surrender form faxed to ${faxNumber} (fax ID: ${result.faxId})`,
          metadata: JSON.stringify({ faxId: result.faxId, faxNumber, status: result.status }),
        },
      });
    }

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "SUBMIT",
      entityType: "form_submission",
      entityId: submissionId,
      changes: { faxNumber, faxId: result.faxId },
    });

    return NextResponse.json({
      faxId: result.faxId,
      status: result.status,
      faxNumber,
      message: result.message,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof FaxError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    console.error("[Fax Send]", err);
    return NextResponse.json({ error: "Fax send failed" }, { status: 500 });
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: submissionId } = await params;
    const user = await requireSessionUser();

    const submission = await db.formSubmission.findFirst({
      where: { id: submissionId },
      select: {
        faxId: true,
        faxStatus: true,
        faxNumber: true,
        faxedAt: true,
        case: { select: { agencyId: true } },
      },
    });

    if (!submission || submission.case.agencyId !== user.agencyId) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    // Return current DB state if no fax in flight or no faxId stored
    const faxIdMatch = submission.faxStatus ? extractFaxId(submission) : null;
    if (!faxIdMatch) {
      return NextResponse.json({
        status: submission.faxStatus ?? "not_sent",
        faxNumber: submission.faxNumber,
        faxedAt: submission.faxedAt,
      });
    }

    // Poll live status from provider
    try {
      const live = await getFaxStatus(faxIdMatch);

      // Sync status back to DB if it changed
      if (live.status !== submission.faxStatus) {
        await db.formSubmission.update({
          where: { id: submissionId },
          data: {
            faxStatus: live.status,
            faxedAt: live.sentAt ?? submission.faxedAt,
          },
        });
      }

      return NextResponse.json({
        faxId: faxIdMatch,
        status: live.status,
        faxNumber: submission.faxNumber,
        faxedAt: live.sentAt ?? submission.faxedAt,
        pages: live.pages,
        errorMessage: live.errorMessage,
      });
    } catch {
      // If live poll fails, return DB state
      return NextResponse.json({
        status: submission.faxStatus,
        faxNumber: submission.faxNumber,
        faxedAt: submission.faxedAt,
      });
    }
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to get fax status" }, { status: 500 });
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function buildFilledPdf(submission: {
  filledPdfS3Key: string | null;
  signatureDataUrl: string | null;
  formDataJson: string | null;
  carrierForm: { templateJson: string; pdfType: string; pdfTemplateS3Key: string | null };
  case: {
    caseNumber: string;
    existingPolicyNumber: string | null;
    existingPolicyType: string | null;
    existingPolicyAmount: string | null;
    newPolicyNumber: string | null;
    newCarrierName: string | null;
    effectiveDate: Date | null;
    carrier: { name: string } | null;
    client: {
      firstName: string; lastName: string; email: string | null; phone: string | null;
      dobEncrypted: string; ssnEncrypted: string | null; ssnLast4: string | null;
      addressLine1: string | null; city: string | null; state: string | null; zip: string | null;
      bankNameEncrypted: string | null; bankRoutingEncrypted: string | null;
      bankAccountEncrypted: string | null; bankAccountType: string | null;
    };
    agent: { firstName: string; lastName: string; email: string; npn: string | null };
  };
}): Promise<Uint8Array> {
  const { pdfTemplateS3Key, templateJson, pdfType } = submission.carrierForm;

  if (!pdfTemplateS3Key) {
    throw new FaxError("No template PDF uploaded for this form");
  }

  // Fetch template PDF from S3
  const downloadUrl = await getDownloadPresignedUrl(pdfTemplateS3Key);
  const pdfRes = await fetch(downloadUrl);
  if (!pdfRes.ok) throw new FaxError("Failed to fetch template PDF from S3");
  const pdfBuffer = await pdfRes.arrayBuffer();
  const templatePdfBytes = new Uint8Array(pdfBuffer);

  // Parse template field definitions
  let fields: unknown[] = [];
  try { fields = JSON.parse(templateJson); } catch {}

  const template = {
    pdfType: pdfType as "FLAT" | "INTERACTIVE",
    fields: fields as TemplateFieldDefinition[],
  };

  // Resolve live data sources
  const filledData = resolveDataSources({
    client: submission.case.client,
    case: {
      caseNumber: submission.case.caseNumber,
      existingPolicyNumber: submission.case.existingPolicyNumber,
      existingPolicyType: submission.case.existingPolicyType,
      existingPolicyAmount: submission.case.existingPolicyAmount,
      newPolicyNumber: submission.case.newPolicyNumber,
      newCarrierName: submission.case.newCarrierName,
      effectiveDate: submission.case.effectiveDate,
    },
    carrier: submission.case.carrier,
    agent: submission.case.agent,
  });

  return fillCarrierForm(templatePdfBytes, template, filledData, submission.signatureDataUrl);
}

function extractFaxId(submission: { faxId?: string | null }): string | null {
  return submission.faxId ?? null;
}
