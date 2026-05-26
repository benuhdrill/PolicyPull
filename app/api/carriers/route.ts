import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";

// GET /api/carriers — List all active carriers
export async function GET(req: NextRequest) {
  try {
    await requireSessionUser();

    const carriers = await db.carrier.findMany({
      where: { isActive: true },
      select: { id: true, name: true, faxNumber: true, logoUrl: true },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ data: carriers });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to fetch carriers" }, { status: 500 });
  }
}
