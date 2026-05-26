import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { fillCarrierForm, resolveDataSources } from "@/lib/pdf-fill";
import { generateSurrenderFormPdf } from "@/lib/pdf";
import { getDownloadPresignedUrl } from "@/lib/s3";
import { writeAuditLog } from "@/lib/audit";
import { TemplateFieldDefinition, TemplateDefinition } from "@/types/templates";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: submissionId } = await params;
    const user = await requireSessionUser();

    const submission = await db.formSubmission.findFirst({
      where: { id: submissionId },
      include: {
        carrierForm: true,
        case: {
          include: {
            client: true,
            carrier: { select: { name: true, faxNumber: true } },
            agent: { select: { firstName: true, lastName: true, email: true, npn: true } },
          },
        },
      },
    });

    if (!submission || submission.case.agencyId !== user.agencyId) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    const c = submission.case;
    let pdfBytes: Uint8Array;

    const { pdfTemplateS3Key, templateJson, pdfType } = submission.carrierForm;

    if (pdfTemplateS3Key) {
      // Use the real carrier template with coordinate/field fill
      const downloadUrl = await getDownloadPresignedUrl(pdfTemplateS3Key);
      const pdfRes = await fetch(downloadUrl);
      if (!pdfRes.ok) throw new Error("Failed to fetch template PDF");
      const templatePdfBytes = new Uint8Array(await pdfRes.arrayBuffer());

      let fields: TemplateFieldDefinition[] = [];
      try {
        const parsed = JSON.parse(templateJson);
        fields = Array.isArray(parsed) ? parsed : [];
      } catch {}

      const template: TemplateDefinition = {
        pdfType: pdfType as "FLAT" | "INTERACTIVE",
        fields,
      };

      const filledData = resolveDataSources({
        client: c.client,
        case: {
          caseNumber: c.caseNumber,
          existingPolicyNumber: c.existingPolicyNumber,
          existingPolicyType: c.existingPolicyType,
          existingPolicyAmount: c.existingPolicyAmount,
          newPolicyNumber: c.newPolicyNumber,
          newCarrierName: c.newCarrierName,
          effectiveDate: c.effectiveDate,
        },
        carrier: c.carrier,
        agent: c.agent,
      });

      pdfBytes = await fillCarrierForm(
        templatePdfBytes,
        template,
        filledData,
        submission.signatureDataUrl ?? null
      );
    } else {
      // Fallback: generate a generic surrender form (no template PDF uploaded)
      const formData: Record<string, string> = {
        caseNumber: c.caseNumber,
        clientName: `${c.client.firstName} ${c.client.lastName}`,
        dateOfBirth: "",
        ssnLast4: c.client.ssnLast4 ?? "",
        email: c.client.email ?? "",
        phone: c.client.phone ?? "",
        address: [c.client.addressLine1, c.client.city, c.client.state, c.client.zip]
          .filter(Boolean).join(", "),
        carrierName: c.carrier?.name ?? "",
        policyNumber: c.existingPolicyNumber ?? "",
        policyType: c.existingPolicyType ?? "",
        policyAmount: c.existingPolicyAmount ?? "",
        bankAccountType: c.client.bankAccountType ?? "",
      };

      if (submission.formDataJson) {
        try { Object.assign(formData, JSON.parse(submission.formDataJson)); } catch {}
      }

      pdfBytes = await generateSurrenderFormPdf(formData, user.agencyName);
    }

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "EXPORT",
      entityType: "form_submission",
      entityId: submissionId,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="surrender-${c.caseNumber}.pdf"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[PDF Export]", err);
    return NextResponse.json({ error: "PDF generation failed" }, { status: 500 });
  }
}
