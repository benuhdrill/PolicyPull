import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { CaseStatusBadge } from "@/components/cases/CaseStatusBadge";
import { formatDate, timeAgo } from "@/lib/utils";
import { CaseStatus } from "@prisma/client";
import Link from "next/link";
import { AlertTriangle, ArrowRight, FolderOpen } from "lucide-react";

const STATUS_TABS: { label: string; value: CaseStatus | "ALL" }[] = [
  { label: "All Active", value: "ALL" },
  { label: "Intake", value: "INTAKE" },
  { label: "Docs Pending", value: "DOCUMENTS_PENDING" },
  { label: "Ready to Review", value: "READY_FOR_REVIEW" },
  { label: "Approved", value: "AGENT_APPROVED" },
  { label: "Submitted", value: "SUBMITTED" },
  { label: "Complete", value: "COMPLETE" },
];

export default async function CasesPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; status?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const statusFilter = sp.status as CaseStatus | undefined;
  const searchQuery = sp.q;

  const whereClause = {
    agencyId: user.agencyId,
    ...(user.role === "AGENT" ? { agentId: user.id } : {}),
    ...(statusFilter ? { status: statusFilter } : { status: { notIn: ["COMPLETE", "REJECTED"] as CaseStatus[] } }),
    ...(searchQuery
      ? {
          OR: [
            { caseNumber: { contains: searchQuery, mode: "insensitive" as const } },
            { client: { firstName: { contains: searchQuery, mode: "insensitive" as const } } },
            { client: { lastName: { contains: searchQuery, mode: "insensitive" as const } } },
            { existingPolicyNumber: { contains: searchQuery, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const cases = await db.case.findMany({
    where: whereClause,
    orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
    take: 50,
    include: {
      client: { select: { firstName: true, lastName: true } },
      carrier: { select: { name: true } },
      agent: { select: { firstName: true, lastName: true } },
      _count: { select: { documents: true } },
    },
  });

  // Status counts for tabs
  const counts = await db.case.groupBy({
    by: ["status"],
    where: { agencyId: user.agencyId, ...(user.role === "AGENT" ? { agentId: user.id } : {}) },
    _count: true,
  });
  const countMap = Object.fromEntries(counts.map((c) => [c.status, c._count]));

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Replacement Cases"
        subtitle={`${cases.length} cases shown`}
        action={{ label: "New Case", href: "/dashboard/cases/new" }}
      />

      <div className="flex-1 overflow-y-auto">
        {/* Status filter tabs */}
        <div className="bg-white border-b px-6">
          <div className="flex gap-1 overflow-x-auto">
            {STATUS_TABS.map((tab) => {
              const count = tab.value === "ALL"
                ? Object.entries(countMap).filter(([s]) => !["COMPLETE", "REJECTED"].includes(s)).reduce((a, [, v]) => a + v, 0)
                : countMap[tab.value] ?? 0;
              const isActive = tab.value === "ALL" ? !statusFilter : statusFilter === tab.value;

              return (
                <Link
                  key={tab.value}
                  href={tab.value === "ALL" ? "/dashboard/cases" : `/dashboard/cases?status=${tab.value}`}
                  className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm font-medium border-b-2 transition-colors ${
                    isActive
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {tab.label}
                  {count > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      isActive ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"
                    }`}>
                      {count}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Cases table */}
        <div className="p-6">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            {cases.length === 0 ? (
              <div className="py-16 text-center">
                <FolderOpen className="mx-auto h-10 w-10 text-gray-200" />
                <p className="mt-3 text-sm font-medium text-gray-500">No cases found</p>
                <p className="mt-1 text-xs text-gray-400">
                  {searchQuery ? "Try a different search term" : "Create a new replacement case to get started"}
                </p>
                <Link
                  href="/dashboard/cases/new"
                  className="mt-4 inline-flex items-center gap-1.5 text-sm text-blue-600 font-medium hover:underline"
                >
                  New Case <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-50 bg-gray-50/50">
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Case</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Client</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden md:table-cell">Carrier</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">Agent</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">Updated</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Docs</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {cases.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50/60 transition-colors group">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          {c.priority >= 2 && <AlertTriangle className="h-3.5 w-3.5 text-red-400 flex-shrink-0" />}
                          <span className="font-mono text-xs text-gray-500">{c.caseNumber}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-medium text-gray-900">
                          {c.client.firstName} {c.client.lastName}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 hidden md:table-cell">
                        <span className="text-gray-600">{c.carrier?.name ?? <span className="text-gray-300">—</span>}</span>
                      </td>
                      <td className="px-5 py-3.5 hidden lg:table-cell">
                        <span className="text-gray-600">{c.agent.firstName} {c.agent.lastName}</span>
                      </td>
                      <td className="px-5 py-3.5">
                        <CaseStatusBadge status={c.status} />
                      </td>
                      <td className="px-5 py-3.5 hidden lg:table-cell">
                        <span className="text-gray-400 text-xs">{timeAgo(c.updatedAt)}</span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="text-xs text-gray-400">{c._count.documents}</span>
                      </td>
                      <td className="px-3 py-3.5">
                        <Link href={`/dashboard/cases/${c.id}`}>
                          <ArrowRight className="h-4 w-4 text-gray-300 group-hover:text-blue-500 transition-colors" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
