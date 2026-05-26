import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { getUploadPresignedUrl, buildS3Key, getAllowedMimeTypes, MAX_FILE_SIZE_BYTES } from "@/lib/s3";
import { z } from "zod";

const schema = z.object({
  caseId: z.string(),
  fileName: z.string().min(1),
  contentType: z.string(),
  fileSize: z.number().positive(),
  docType: z.string(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionUser();
    const body = schema.parse(await req.json());

    // Verify the case belongs to the user's agency
    const caseRecord = await db.case.findFirst({
      where: { id: body.caseId, agencyId: user.agencyId },
    });

    if (!caseRecord) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    // Validate file type
    if (!getAllowedMimeTypes().includes(body.contentType)) {
      return NextResponse.json(
        { error: "File type not allowed. Use PDF, PNG, JPG, or TIFF." },
        { status: 400 }
      );
    }

    // Validate file size
    if (body.fileSize > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File too large. Maximum size is 25MB." },
        { status: 400 }
      );
    }

    const s3Key = buildS3Key(user.agencyId, body.caseId, body.fileName);
    const uploadUrl = await getUploadPresignedUrl(s3Key, body.contentType);

    return NextResponse.json({ uploadUrl, s3Key });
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
