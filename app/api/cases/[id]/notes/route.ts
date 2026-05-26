import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

const schema = z.object({ content: z.string().min(1) });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();
    const { content } = schema.parse(await req.json());

    const caseRecord = await db.case.findFirst({
      where: { id, agencyId: user.agencyId },
    });

    if (!caseRecord) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    const note = await db.caseNote.create({
      data: {
        caseId: id,
        authorId: user.id,
        content,
        isInternal: true,
      },
    });

    await db.caseEvent.create({
      data: {
        caseId: id,
        actorId: user.id,
        eventType: "note_added",
        title: "Note added",
        description: `Internal note added by ${user.firstName} ${user.lastName}`,
      },
    });

    return NextResponse.json({ id: note.id }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
