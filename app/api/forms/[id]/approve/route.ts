import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, canApproveForms, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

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

    const submission = await db.formSubmission.findFirst({
      where: { id: submissionId },
      include: { case: { select: { agencyId: true } } },
    });

    if (!submission || submission.case.agencyId !== user.agencyId) {
      return NextResponse.json({ error: "Form submission not found" }, { status: 404 });
    }

    if (submission.status !== "PENDING_REVIEW") {
      return NextResponse.json({ error: "Form must be in PENDING_REVIEW status" }, { status: 400 });
    }

    await db.formSubmission.update({
      where: { id: submissionId },
      data: {
        status: "APPROVED",
        approvedById: user.id,
        approvedAt: new Date(),
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "APPROVE",
      entityType: "form_submission",
      entityId: submissionId,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
