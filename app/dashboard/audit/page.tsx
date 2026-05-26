import { getSessionUser, canViewAuditLogs } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import { ShieldCheck, CheckCircle2, XCircle } from "lucide-react";
import { AuditAction } from "@prisma/client";

const ACTION_COLORS: Record<string, string> = {
  LOGIN: "info",
  LOGOUT: "secondary",
  CREATE: "success",
  READ: "secondary",
  UPDATE: "warning",
  DELETE: "destructive",
  UPLOAD: "purple",
  DOWNLOAD: "info",
  APPROVE: "success",
  REJECT: "destructive",
  SUBMIT: "purple",
  EXPORT: "info",
  INVITE: "info",
  PERMISSION_DENIED: "destructive",
  SESSION_EXPIRED: "secondary",
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; action?: string; userId?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canViewAuditLogs(user)) redirect("/dashboard");

  const page = parseInt(sp.page ?? "1");
  const pageSize = 50;

  const [logs, total] = await Promise.all([
    db.auditLog.findMany({
      where: {
        agencyId: user.agencyId,
        ...(sp.action ? { action: sp.action as AuditAction } : {}),
        ...(sp.userId ? { userId: sp.userId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: pageSize,
      skip: (page - 1) * pageSize,
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
      },
    }),
    db.auditLog.count({
      where: {
        agencyId: user.agencyId,
        ...(sp.action ? { action: sp.action as AuditAction } : {}),
      },
    }),
  ]);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Audit Log"
        subtitle="Immutable compliance record of all actions"
      />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="mb-4 flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-100 px-4 py-3">
          <ShieldCheck className="h-4 w-4 text-blue-600 flex-shrink-0" />
          <p className="text-sm text-blue-700">
            All entries are append-only and cannot be modified. Total: <strong>{total.toLocaleString()}</strong> events logged.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-50 bg-gray-50/50">
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Timestamp</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">User</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Action</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden md:table-cell">Entity</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">IP</th>
                <th className="px-5 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {logs.map((log) => (
                <tr key={log.id} className={`${!log.success ? "bg-red-50/30" : ""}`}>
                  <td className="px-5 py-3 font-mono text-xs text-gray-500 whitespace-nowrap">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="px-5 py-3">
                    {log.user ? (
                      <div>
                        <p className="text-xs font-medium text-gray-900">
                          {log.user.firstName} {log.user.lastName}
                        </p>
                        <p className="text-xs text-gray-400">{log.user.email}</p>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">System</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <Badge variant={(ACTION_COLORS[log.action] ?? "secondary") as "info" | "secondary" | "success" | "warning" | "destructive" | "purple"}>
                      {log.action}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 hidden md:table-cell">
                    <span className="text-xs text-gray-600">
                      {log.entityType}
                      {log.entityId && (
                        <span className="ml-1 font-mono text-gray-400">
                          {log.entityId.slice(0, 8)}…
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-5 py-3 hidden lg:table-cell">
                    <span className="font-mono text-xs text-gray-400">{log.ipAddress ?? "—"}</span>
                  </td>
                  <td className="px-5 py-3 text-center">
                    {log.success ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 mx-auto" />
                    ) : (
                      <span title={log.errorMsg ?? ""}><XCircle className="h-4 w-4 text-red-500 mx-auto" /></span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {logs.length === 0 && (
            <div className="py-12 text-center">
              <p className="text-sm text-gray-400">No audit events found</p>
            </div>
          )}
        </div>

        {/* Pagination */}
        {total > pageSize && (
          <div className="mt-4 flex items-center justify-between text-sm text-gray-500">
            <span>
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <a href={`?page=${page - 1}`} className="px-3 py-1 rounded border border-gray-200 hover:bg-gray-50">
                  Previous
                </a>
              )}
              {page * pageSize < total && (
                <a href={`?page=${page + 1}`} className="px-3 py-1 rounded border border-gray-200 hover:bg-gray-50">
                  Next
                </a>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
