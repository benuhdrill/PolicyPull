import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { z } from "zod";

const registerDocSchema = z.object({
  caseId: z.string(),
  s3Key: z.string(),
  fileName: z.string(),
  fileSize: z.number().positive(),
  mimeType: z.string(),
  docType: z.string(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionUser();
    const body = registerDocSchema.parse(await req.json());

    const caseRecord = await db.case.findFirst({
      where: { id: body.caseId, agencyId: user.agencyId },
    });

    if (!caseRecord) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    const doc = await db.document.create({
      data: {
        caseId: body.caseId,
        type: body.docType as any,
        status: "OCR_PENDING",
        fileName: body.fileName,
        fileSize: body.fileSize,
        mimeType: body.mimeType,
        s3Key: body.s3Key,
        s3Bucket: process.env.AWS_S3_BUCKET!,
        uploadedById: user.id,
      },
    });

    // Update case status to DOCUMENTS_PENDING if still in INTAKE
    if (caseRecord.status === "INTAKE") {
      await db.case.update({
        where: { id: body.caseId },
        data: { status: "DOCUMENTS_PENDING" },
      });
    }

    await db.caseEvent.create({
      data: {
        caseId: body.caseId,
        actorId: user.id,
        eventType: "document_uploaded",
        title: "Document uploaded",
        description: `${body.fileName} (${body.docType.replace(/_/g, " ").toLowerCase()}) uploaded by ${user.firstName} ${user.lastName}`,
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "UPLOAD",
      entityType: "document",
      entityId: doc.id,
      changes: { fileName: body.fileName, docType: body.docType, fileSize: body.fileSize },
    });

    // TODO: Queue OCR job (Textract) — in production this would be an SQS/Lambda trigger
    // For now, trigger synchronously in the OCR endpoint

    return NextResponse.json({ id: doc.id }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
