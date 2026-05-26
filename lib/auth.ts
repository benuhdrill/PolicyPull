import { getSession } from "@auth0/nextjs-auth0";
import { db } from "@/lib/db";
import { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";

export interface SessionUser {
  id: string;
  auth0Id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  agencyId: string;
  agencyName: string;
  mfaEnrolled: boolean;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getSession();
  if (!session?.user) return null;

  const user = await db.user.findUnique({
    where: { auth0Id: session.user.sub },
    include: { agency: { select: { id: true, name: true } } },
  });

  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    auth0Id: user.auth0Id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    agencyId: user.agencyId,
    agencyName: user.agency.name,
    mfaEnrolled: user.mfaEnrolled,
  };
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("Unauthorized", 401);
  return user;
}

export async function requireRole(
  user: SessionUser,
  ...roles: UserRole[]
): Promise<void> {
  if (!roles.includes(user.role)) {
    throw new AuthError("Insufficient permissions", 403);
  }
}

export function canManageCase(user: SessionUser, caseAgentId: string): boolean {
  if (user.role === UserRole.SUPER_ADMIN) return true;
  if (user.role === UserRole.AGENCY_ADMIN) return true;
  if (user.role === UserRole.AGENT && user.id === caseAgentId) return true;
  return false;
}

export function canApproveForms(user: SessionUser): boolean {
  return (["SUPER_ADMIN", "AGENCY_ADMIN", "AGENT"] as const).includes(user.role as "SUPER_ADMIN" | "AGENCY_ADMIN" | "AGENT");
}

export function canViewAuditLogs(user: SessionUser): boolean {
  return (["SUPER_ADMIN", "AGENCY_ADMIN"] as const).includes(user.role as "SUPER_ADMIN" | "AGENCY_ADMIN");
}

export function canManageTemplates(user: SessionUser): boolean {
  return (["SUPER_ADMIN", "AGENCY_ADMIN"] as const).includes(user.role as "SUPER_ADMIN" | "AGENCY_ADMIN");
}

export class AuthError extends Error {
  constructor(
    message: string,
    public statusCode: number = 401
  ) {
    super(message);
    this.name = "AuthError";
  }
}
