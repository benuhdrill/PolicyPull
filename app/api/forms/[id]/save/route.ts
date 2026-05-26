import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { z } from "zod";

const schema = z.object({
  carrierFormId: z.string(),
  fieldValues: z.record(z.string()),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: caseId } = await params;
    const user = await requireSessionUser();
    const { carrierFormId, fieldValues } = schema.parse(await req.json());

    const caseRecord = await db.case.findFirst({
      where: { id: caseId, agencyId: user.agencyId },
    });

    if (!caseRecord) return NextResponse.json({ error: "Case not found" }, { status: 404 });

    const submission = await db.formSubmission.create({
      data: {
        caseId,
        carrierFormId,
        status: "PENDING_REVIEW",
        formDataJson: JSON.stringify(fieldValues),
      },
    });

    if (["DOCUMENTS_PENDING", "INTAKE"].includes(caseRecord.status)) {
      await db.case.update({
        where: { id: caseId },
        data: { status: "READY_FOR_REVIEW" },
      });
    }

    await db.caseEvent.create({
      data: {
        caseId,
        actorId: user.id,
        eventType: "form_generated",
        title: "Surrender form generated",
        description: `Form filled and submitted for review by ${user.firstName} ${user.lastName}`,
      },
    });

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "CREATE",
      entityType: "form_submission",
      entityId: submission.id,
    });

    return NextResponse.json({ id: submission.id }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
