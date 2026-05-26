import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { extractDocumentData } from "@/lib/textract";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();

    const doc = await db.document.findFirst({
      where: { id },
      include: { case: { select: { agencyId: true, id: true } } },
    });

    if (!doc || doc.case.agencyId !== user.agencyId) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    await db.document.update({
      where: { id },
      data: { status: "OCR_PENDING" },
    });

    const ocrResult = await extractDocumentData(doc.s3Bucket, doc.s3Key);

    await db.document.update({
      where: { id },
      data: {
        status: "OCR_COMPLETE",
        ocrDataJson: JSON.stringify(ocrResult),
        ocrConfidence: ocrResult.averageConfidence,
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "READ",
      entityType: "document_ocr",
      entityId: id,
    });

    return NextResponse.json({
      fields: ocrResult.fields,
      averageConfidence: ocrResult.averageConfidence,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[OCR]", err);
    return NextResponse.json({ error: "OCR processing failed" }, { status: 500 });
  }
}
