import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { UserCircle, Shield, ShieldCheck } from "lucide-react";
import { InviteUserButton } from "@/components/users/InviteUserButton";
import { UserRole } from "@prisma/client";

const ROLE_CONFIG: Record<UserRole, { label: string; variant: "default" | "secondary" | "info" | "warning" | "destructive" | "success" | "purple" | "outline" }> = {
  SUPER_ADMIN: { label: "Super Admin", variant: "destructive" },
  AGENCY_ADMIN: { label: "Agency Admin", variant: "warning" },
  AGENT: { label: "Agent", variant: "info" },
  STAFF: { label: "Staff", variant: "secondary" },
};

export default async function UsersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!["SUPER_ADMIN", "AGENCY_ADMIN"].includes(user.role)) redirect("/dashboard");

  const users = await db.user.findMany({
    where: { agencyId: user.agencyId },
    orderBy: [{ role: "asc" }, { firstName: "asc" }],
    include: {
      _count: { select: { cases: true } },
    },
  });

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header title="Team" subtitle={`${users.length} users in your agency`} />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="mb-4 flex items-center justify-between">
          <div />
          <InviteUserButton agencyId={user.agencyId} />
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-50 bg-gray-50/50">
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">User</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Role</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden md:table-cell">Cases</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">MFA</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">Joined</th>
                <th className="px-5 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {users.map((u) => {
                const roleConfig = ROLE_CONFIG[u.role];
                return (
                  <tr key={u.id} className={!u.isActive ? "opacity-50" : ""}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-600">
                          {u.firstName[0]}{u.lastName[0]}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{u.firstName} {u.lastName}</p>
                          <p className="text-xs text-gray-400">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant={roleConfig.variant}>{roleConfig.label}</Badge>
                    </td>
                    <td className="px-5 py-3.5 hidden md:table-cell">
                      <span className="text-gray-600">{u._count.cases}</span>
                    </td>
                    <td className="px-5 py-3.5 hidden lg:table-cell">
                      {u.mfaEnrolled ? (
                        <div className="flex items-center gap-1 text-emerald-600 text-xs font-medium">
                          <ShieldCheck className="h-3.5 w-3.5" /> Enrolled
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-amber-500 text-xs font-medium">
                          <Shield className="h-3.5 w-3.5" /> Pending
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 hidden lg:table-cell">
                      <span className="text-xs text-gray-400">{formatDate(u.createdAt)}</span>
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <Badge variant={u.isActive ? "success" : "secondary"}>
                        {u.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
