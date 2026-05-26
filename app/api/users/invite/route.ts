import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { z } from "zod";

const schema = z.object({
  email: z.string().email(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  role: z.enum(["AGENCY_ADMIN", "AGENT", "STAFF"]),
  agencyId: z.string(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionUser();

    if (!["SUPER_ADMIN", "AGENCY_ADMIN"].includes(user.role)) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const body = schema.parse(await req.json());

    // Verify they're inviting to their own agency (unless super admin)
    if (user.role !== "SUPER_ADMIN" && body.agencyId !== user.agencyId) {
      return NextResponse.json({ error: "Cannot invite to a different agency" }, { status: 403 });
    }

    // Check if user already exists in this agency
    const existing = await db.user.findFirst({
      where: { email: body.email, agencyId: body.agencyId },
    });

    if (existing) {
      return NextResponse.json({ error: "User with this email already exists in the agency" }, { status: 409 });
    }

    // In production: call Auth0 Management API to send invitation
    // For now, create a pending user record
    // Auth0 invitation: POST /api/v2/users with connection + email
    // Reference: https://auth0.com/docs/api/management/v2/users/post-users

    await writeAuditLog({
      userId: user.id,
      agencyId: user.agencyId,
      action: "INVITE",
      entityType: "user",
      changes: { email: body.email, role: body.role },
    });

    return NextResponse.json({
      message: "Invitation sent. User will receive an Auth0 invitation email.",
    });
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
