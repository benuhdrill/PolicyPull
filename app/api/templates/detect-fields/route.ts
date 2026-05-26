import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, canManageTemplates, AuthError } from "@/lib/auth";
import { getDownloadPresignedUrl } from "@/lib/s3";

// POST /api/templates/detect-fields
// Fetches the uploaded PDF from S3 and extracts AcroForm field names using pdf-lib.
// Returns { fields: string[], pdfType: "INTERACTIVE" | "FLAT", pageCount: number }

export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionUser();
    if (!canManageTemplates(user)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const { s3Key } = await req.json();
    if (!s3Key || typeof s3Key !== "string") {
      return NextResponse.json({ error: "s3Key is required" }, { status: 400 });
    }

    // Fetch PDF from S3
    const downloadUrl = await getDownloadPresignedUrl(s3Key);
    const pdfRes = await fetch(downloadUrl);
    if (!pdfRes.ok) {
      return NextResponse.json({ error: "Failed to fetch PDF from storage" }, { status: 502 });
    }
    const pdfBuffer = await pdfRes.arrayBuffer();

    // Use pdf-lib to inspect AcroForm fields
    const { PDFDocument } = await import("pdf-lib");
    const pdfDoc = await PDFDocument.load(new Uint8Array(pdfBuffer), { ignoreEncryption: true });
    const pageCount = pdfDoc.getPageCount();

    let fields: string[] = [];
    let pdfType: "INTERACTIVE" | "FLAT" = "FLAT";

    try {
      const form = pdfDoc.getForm();
      const pdfFields = form.getFields();
      if (pdfFields.length > 0) {
        pdfType = "INTERACTIVE";
        fields = pdfFields.map((f) => f.getName()).filter(Boolean);
      }
    } catch {
      // PDF has no AcroForm — it's a flat/scanned document
    }

    return NextResponse.json({ fields, pdfType, pageCount });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[Detect Fields]", err);
    return NextResponse.json({ error: "Field detection failed" }, { status: 500 });
  }
}
