import { db } from "@/lib/db";
import { AuditAction } from "@prisma/client";
import { headers } from "next/headers";

interface AuditLogParams {
  userId?: string;
  agencyId?: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  changes?: Record<string, unknown>;
  success?: boolean;
  errorMsg?: string;
  sessionId?: string;
}

export async function writeAuditLog(params: AuditLogParams): Promise<void> {
  try {
    const headersList = await headers();
    const ipAddress =
      headersList.get("x-forwarded-for")?.split(",")[0].trim() ??
      headersList.get("x-real-ip") ??
      "unknown";
    const userAgent = headersList.get("user-agent") ?? "unknown";

    await db.auditLog.create({
      data: {
        userId: params.userId,
        agencyId: params.agencyId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        changes: params.changes ? JSON.stringify(sanitizeChanges(params.changes)) : null,
        ipAddress,
        userAgent,
        sessionId: params.sessionId,
        success: params.success ?? true,
        errorMsg: params.errorMsg,
      },
    });
  } catch (error) {
    // Audit log failure should NEVER break the main operation — only log to stderr
    console.error("[AuditLog] Failed to write audit log:", error);
  }
}

// Strip or hash any PII before storing in audit logs
function sanitizeChanges(changes: Record<string, unknown>): Record<string, unknown> {
  const sensitiveKeys = [
    "ssn", "ssnEncrypted", "dobEncrypted", "bankRoutingEncrypted",
    "bankAccountEncrypted", "password", "secret", "token",
  ];

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(changes)) {
    if (sensitiveKeys.some((k) => key.toLowerCase().includes(k))) {
      sanitized[key] = "[REDACTED]";
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}
