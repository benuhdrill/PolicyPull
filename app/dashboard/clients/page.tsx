import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import { Users, ArrowRight, FolderOpen } from "lucide-react";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const clients = await db.client.findMany({
    where: {
      agencyId: user.agencyId,
      isActive: true,
      ...(sp.q
        ? {
            OR: [
              { firstName: { contains: sp.q, mode: "insensitive" } },
              { lastName: { contains: sp.q, mode: "insensitive" } },
              { email: { contains: sp.q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      _count: { select: { cases: true } },
    },
  });

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Clients"
        subtitle={`${clients.length} clients in your agency`}
      />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          {clients.length === 0 ? (
            <div className="py-16 text-center">
              <Users className="mx-auto h-10 w-10 text-gray-200" />
              <p className="mt-3 text-sm font-medium text-gray-500">No clients yet</p>
              <p className="text-xs text-gray-400 mt-1">Clients are created when you start a new replacement case</p>
              <Link href="/dashboard/cases/new" className="mt-4 inline-flex items-center gap-1.5 text-sm text-blue-600 font-medium hover:underline">
                New Case <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50 bg-gray-50/50">
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Client</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden md:table-cell">Contact</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">Location</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Cases</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">Added</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {clients.map((client) => (
                  <tr key={client.id} className="hover:bg-gray-50/60 transition-colors group">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-600">
                          {client.firstName[0]}{client.lastName[0]}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{client.firstName} {client.lastName}</p>
                          {client.ssnLast4 && (
                            <p className="text-xs text-gray-400 font-mono">SSN ***-**-{client.ssnLast4}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 hidden md:table-cell">
                      <p className="text-gray-600">{client.email ?? "—"}</p>
                      <p className="text-xs text-gray-400">{client.phone ?? ""}</p>
                    </td>
                    <td className="px-5 py-3.5 hidden lg:table-cell">
                      <span className="text-gray-600">
                        {[client.city, client.state].filter(Boolean).join(", ") || "—"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/dashboard/cases?clientId=${client.id}`}
                        className="flex items-center gap-1.5 text-blue-600 hover:text-blue-700 font-medium"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        {client._count.cases}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 hidden lg:table-cell">
                      <span className="text-xs text-gray-400">{formatDate(client.createdAt)}</span>
                    </td>
                    <td className="px-3">
                      <Link href={`/dashboard/clients/${client.id}`}>
                        <ArrowRight className="h-4 w-4 text-gray-300 group-hover:text-blue-500 transition-colors" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}
