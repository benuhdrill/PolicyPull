import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, canManageTemplates, AuthError } from "@/lib/auth";
import { getUploadPresignedUrl, MAX_FILE_SIZE_BYTES } from "@/lib/s3";
import { randomUUID } from "crypto";

export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionUser();
    if (!canManageTemplates(user)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const { fileName, fileSize, contentType } = await req.json();

    if (contentType !== "application/pdf") {
      return NextResponse.json({ error: "Only PDF files are accepted" }, { status: 400 });
    }

    if (!fileSize || fileSize > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ error: "File exceeds 25 MB limit" }, { status: 400 });
    }

    const ext = "pdf";
    const s3Key = `templates/${user.agencyId}/${randomUUID()}.${ext}`;
    const uploadUrl = await getUploadPresignedUrl(s3Key, "application/pdf");

    return NextResponse.json({ uploadUrl, s3Key });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[Template Upload URL]", err);
    return NextResponse.json({ error: "Failed to generate upload URL" }, { status: 500 });
  }
}
