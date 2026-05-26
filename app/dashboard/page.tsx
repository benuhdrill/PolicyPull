import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { StatCard } from "@/components/layout/StatCard";
import { CaseStatusBadge } from "@/components/cases/CaseStatusBadge";
import { formatDate, timeAgo } from "@/lib/utils";
import {
  FolderOpen,
  Clock,
  CheckCircle2,
  Upload,
  ArrowRight,
  AlertTriangle,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { startOfMonth } from "date-fns";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const now = new Date();
  const monthStart = startOfMonth(now);

  const [
    activeCases,
    pendingReview,
    completedThisMonth,
    recentCases,
    dueSoonCases,
  ] = await Promise.all([
    db.case.count({
      where: {
        agencyId: user.agencyId,
        status: { notIn: ["COMPLETE", "REJECTED"] },
      },
    }),
    db.case.count({
      where: { agencyId: user.agencyId, status: "READY_FOR_REVIEW" },
    }),
    db.case.count({
      where: {
        agencyId: user.agencyId,
        status: "COMPLETE",
        completedAt: { gte: monthStart },
      },
    }),
    db.case.findMany({
      where: { agencyId: user.agencyId, status: { notIn: ["COMPLETE", "REJECTED"] } },
      orderBy: { updatedAt: "desc" },
      take: 8,
      include: {
        client: { select: { firstName: true, lastName: true } },
        carrier: { select: { name: true } },
        agent: { select: { firstName: true, lastName: true } },
      },
    }),
    db.case.findMany({
      where: {
        agencyId: user.agencyId,
        status: { notIn: ["COMPLETE", "REJECTED"] },
        dueDate: { lte: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000), gte: now },
      },
      orderBy: { dueDate: "asc" },
      take: 4,
      include: {
        client: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Agency Dashboard"
        subtitle={`${greeting}, ${user.firstName}`}
        action={{ label: "New Case", href: "/dashboard/cases/new" }}
      />

      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Stats row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Active Cases"
            value={activeCases}
            icon={FolderOpen}
            iconColor="text-blue-600"
            iconBg="bg-blue-50"
          />
          <StatCard
            title="Pending Review"
            value={pendingReview}
            icon={Clock}
            iconColor="text-amber-600"
            iconBg="bg-amber-50"
            delta={pendingReview > 0 ? { value: "requires attention", positive: false } : undefined}
          />
          <StatCard
            title="Completed This Month"
            value={completedThisMonth}
            icon={CheckCircle2}
            iconColor="text-emerald-600"
            iconBg="bg-emerald-50"
          />
          <StatCard
            title="Due This Week"
            value={dueSoonCases.length}
            icon={TrendingUp}
            iconColor="text-purple-600"
            iconBg="bg-purple-50"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent cases table */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
              <h2 className="text-sm font-semibold text-gray-900">Recent Cases</h2>
              <Link
                href="/dashboard/cases"
                className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium"
              >
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="divide-y divide-gray-50">
              {recentCases.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <FolderOpen className="mx-auto h-8 w-8 text-gray-300" />
                  <p className="mt-2 text-sm text-gray-500">No active cases</p>
                  <Link
                    href="/dashboard/cases/new"
                    className="mt-3 inline-flex items-center gap-1 text-xs text-blue-600 font-medium hover:underline"
                  >
                    Create your first case <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ) : (
                recentCases.map((c) => (
                  <Link
                    key={c.id}
                    href={`/dashboard/cases/${c.id}`}
                    className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50/80 transition-colors group"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-gray-400">{c.caseNumber}</span>
                        <CaseStatusBadge status={c.status} />
                        {c.priority >= 2 && (
                          <span title="Urgent">
                            <AlertTriangle className="h-3 w-3 text-red-500" />
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm font-medium text-gray-900 truncate">
                        {c.client.firstName} {c.client.lastName}
                      </p>
                      <p className="text-xs text-gray-500">
                        {c.carrier?.name ?? "No carrier"} · {c.agent.firstName} {c.agent.lastName}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs text-gray-400">{timeAgo(c.updatedAt)}</p>
                      <ArrowRight className="h-3.5 w-3.5 text-gray-300 group-hover:text-gray-500 mt-1 ml-auto transition-colors" />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>

          {/* Right column */}
          <div className="space-y-4">
            {/* Due soon */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
              <div className="px-5 py-4 border-b border-gray-50">
                <h2 className="text-sm font-semibold text-gray-900">Due This Week</h2>
              </div>
              <div className="divide-y divide-gray-50">
                {dueSoonCases.length === 0 ? (
                  <div className="px-5 py-6 text-center">
                    <p className="text-xs text-gray-400">No upcoming deadlines</p>
                  </div>
                ) : (
                  dueSoonCases.map((c) => (
                    <Link
                      key={c.id}
                      href={`/dashboard/cases/${c.id}`}
                      className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 flex-shrink-0">
                        <Clock className="h-4 w-4 text-red-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {c.client.firstName} {c.client.lastName}
                        </p>
                        <p className="text-xs text-red-500">
                          Due {c.dueDate ? formatDate(c.dueDate) : "—"}
                        </p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>

            {/* Quick actions */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
              <div className="px-5 py-4 border-b border-gray-50">
                <h2 className="text-sm font-semibold text-gray-900">Quick Actions</h2>
              </div>
              <div className="p-3 space-y-1.5">
                {[
                  { href: "/dashboard/cases/new", label: "Start new replacement case", icon: FolderOpen },
                  { href: "/dashboard/clients", label: "Add or look up client", icon: Upload },
                  { href: "/dashboard/cases?filter=review", label: "Review pending forms", icon: Clock },
                ].map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors group"
                  >
                    <Icon className="h-4 w-4 text-gray-400 group-hover:text-blue-500 transition-colors" />
                    {label}
                    <ArrowRight className="h-3.5 w-3.5 text-gray-300 ml-auto group-hover:text-gray-500 transition-colors" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
