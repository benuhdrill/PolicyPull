import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Badge } from "@/components/ui/badge";
import { Building2, Phone, Globe, FileText } from "lucide-react";

export default async function CarriersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const carriers = await db.carrier.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: {
      _count: { select: { forms: true, cases: true } },
    },
  });

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Carrier Directory"
        subtitle={`${carriers.length} active carriers`}
      />

      <main className="flex-1 overflow-y-auto p-6">
        {carriers.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm py-16 text-center">
            <Building2 className="mx-auto h-10 w-10 text-gray-200" />
            <p className="mt-3 text-sm font-medium text-gray-500">No carriers configured</p>
            <p className="text-xs text-gray-400 mt-1">Contact your administrator to add carriers</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {carriers.map((carrier) => (
              <div key={carrier.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 hover:border-blue-200 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-gray-50">
                    <Building2 className="h-6 w-6 text-gray-400" />
                  </div>
                  <div className="flex gap-1.5">
                    <Badge variant="info">{carrier._count.forms} forms</Badge>
                  </div>
                </div>

                <div className="mt-3">
                  <h3 className="font-semibold text-gray-900">{carrier.name}</h3>
                  {carrier.address && (
                    <p className="text-xs text-gray-500 mt-1">
                      {[carrier.city, carrier.state, carrier.zip].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-1.5">
                  {carrier.phone && (
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Phone className="h-3.5 w-3.5" />
                      {carrier.phone}
                    </div>
                  )}
                  {carrier.faxNumber && (
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Phone className="h-3.5 w-3.5 opacity-50" />
                      Fax: {carrier.faxNumber}
                    </div>
                  )}
                  {carrier.website && (
                    <a
                      href={carrier.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-xs text-blue-600 hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Website
                    </a>
                  )}
                </div>

                {carrier._count.cases > 0 && (
                  <div className="mt-4 pt-4 border-t border-gray-50">
                    <p className="text-xs text-gray-400">
                      <FileText className="h-3 w-3 inline mr-1" />
                      {carrier._count.cases} cases in your agency
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
