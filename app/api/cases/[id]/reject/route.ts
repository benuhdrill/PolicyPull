import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, canManageCase, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { z } from "zod";

const schema = z.object({ reason: z.string().min(1) });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();
    const { reason } = schema.parse(await req.json());

    const caseRecord = await db.case.findFirst({
      where: { id, agencyId: user.agencyId },
    });

    if (!caseRecord) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    if (!canManageCase(user, caseRecord.agentId)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    await db.case.update({
      where: { id },
      data: { status: "REJECTED", rejectionReason: reason },
    });

    await db.caseEvent.create({
      data: {
        caseId: id,
        actorId: user.id,
        eventType: "form_rejected",
        title: "Case rejected",
        description: `Rejected by ${user.firstName} ${user.lastName}: ${reason}`,
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "REJECT",
      entityType: "case",
      entityId: id,
      changes: { reason },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Reason is required" }, { status: 400 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
