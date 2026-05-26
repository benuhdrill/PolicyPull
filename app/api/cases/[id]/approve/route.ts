import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, canApproveForms, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();

    if (!canApproveForms(user)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const caseRecord = await db.case.findFirst({
      where: { id, agencyId: user.agencyId },
    });

    if (!caseRecord) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    if (caseRecord.status !== "READY_FOR_REVIEW") {
      return NextResponse.json(
        { error: "Case must be in READY_FOR_REVIEW status to approve" },
        { status: 400 }
      );
    }

    await db.case.update({
      where: { id },
      data: { status: "AGENT_APPROVED" },
    });

    await db.caseEvent.create({
      data: {
        caseId: id,
        actorId: user.id,
        eventType: "form_approved",
        title: "Case approved for submission",
        description: `Approved by ${user.firstName} ${user.lastName}`,
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "APPROVE",
      entityType: "case",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
