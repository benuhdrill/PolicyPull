import { getSessionUser, canManageTemplates } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/layout/Header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { FileText, Building2, Plus, Pencil, Layers } from "lucide-react";

export default async function TemplatesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canManageTemplates(user)) redirect("/dashboard");

  const templates = await db.carrierForm.findMany({
    where: {
      OR: [
        { agencyId: null },
        { agencyId: user.agencyId },
      ],
    },
    orderBy: [{ carrier: { name: "asc" } }, { name: "asc" }],
    include: {
      carrier: { select: { name: true } },
    },
  });

  const activeCount = templates.filter((t) => t.isActive).length;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Form Templates"
        subtitle={`${activeCount} active carrier form${activeCount !== 1 ? "s" : ""}`}
        action={{ label: "New Template", href: "/dashboard/templates/new" }}
      />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          {templates.length === 0 ? (
            <div className="py-16 text-center">
              <Layers className="mx-auto h-10 w-10 text-gray-200" />
              <p className="mt-3 text-sm font-medium text-gray-500">No templates yet</p>
              <p className="text-xs text-gray-400 mt-1 mb-6">
                Upload carrier surrender forms to automate PDF filling
              </p>
              <Link href="/dashboard/templates/new">
                <Button size="sm">
                  <Plus className="h-4 w-4" /> Add First Template
                </Button>
              </Link>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50 bg-gray-50/50">
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Template</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Carrier</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Version</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden md:table-cell">Fields</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden md:table-cell">Type</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden lg:table-cell">Updated</th>
                  <th className="px-5 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {templates.map((t) => {
                  let fieldCount = 0;
                  try { fieldCount = JSON.parse(t.templateJson).length; } catch {}

                  return (
                    <tr key={t.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50">
                            <FileText className="h-4 w-4 text-blue-500" />
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">{t.name}</p>
                            {t.description && (
                              <p className="text-xs text-gray-400 line-clamp-1">{t.description}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 text-gray-600">
                          <Building2 className="h-3.5 w-3.5 text-gray-400" />
                          {t.carrier.name}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge variant="secondary">v{t.version}</Badge>
                      </td>
                      <td className="px-5 py-3.5 hidden md:table-cell">
                        <span className="text-gray-600">{fieldCount} field{fieldCount !== 1 ? "s" : ""}</span>
                      </td>
                      <td className="px-5 py-3.5 hidden md:table-cell">
                        <Badge variant={t.pdfType === "INTERACTIVE" ? "info" : "secondary"}>
                          {t.pdfType === "INTERACTIVE" ? "Interactive" : "Flat"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 hidden lg:table-cell">
                        <span className="text-xs text-gray-400">{formatDate(t.updatedAt)}</span>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <Badge variant={t.isActive ? "success" : "secondary"}>
                          {t.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link href={`/dashboard/templates/${t.id}/edit`}>
                          <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-700">
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}
