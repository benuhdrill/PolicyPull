import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await requireSessionUser();

    const forms = await db.carrierForm.findMany({
      where: {
        carrierId: id,
        isActive: true,
        OR: [{ agencyId: null }, { agencyId: user.agencyId }],
      },
      select: { id: true, name: true, version: true },
      orderBy: { name: "asc" },
    });

    return NextResponse.json(forms);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
