import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();

    const caseRecord = await db.case.findFirst({
      where: { id, agencyId: user.agencyId },
      include: {
        client: true,
        carrier: { select: { id: true, name: true, faxNumber: true } },
        agent: { select: { id: true, firstName: true, lastName: true, email: true } },
        documents: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true, fileName: true, fileType: true, fileSize: true,
            status: true, createdAt: true,
          },
        },
        formSubmissions: {
          orderBy: { createdAt: "desc" },
          include: {
            carrierForm: { select: { name: true, version: true } },
            carrier: { select: { name: true, faxNumber: true } },
            approvedBy: { select: { firstName: true, lastName: true } },
          },
        },
        events: {
          orderBy: { createdAt: "desc" },
          take: 20,
          include: {
            actor: { select: { firstName: true, lastName: true } },
          },
        },
        notes: {
          orderBy: { createdAt: "desc" },
          include: {
            author: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    if (!caseRecord) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "READ",
      entityType: "case",
      entityId: id,
    });

    return NextResponse.json({ data: caseRecord });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
