import { getSessionUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { ShieldCheck, User, Building2 } from "lucide-react";

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header title="Settings" subtitle="Account and security settings" />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Profile */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <User className="h-4 w-4 text-gray-400" /> Your Profile
            </h3>
            <dl className="space-y-3">
              {[
                ["Name", `${user.firstName} ${user.lastName}`],
                ["Email", user.email],
                ["Role", user.role.replace(/_/g, " ")],
                ["Agency", user.agencyName],
              ].map(([label, value]) => (
                <div key={label} className="flex gap-4 text-sm">
                  <dt className="w-24 text-gray-500 flex-shrink-0">{label}</dt>
                  <dd className="font-medium text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Security */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-gray-400" /> Security
            </h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between py-3 border-b border-gray-50">
                <div>
                  <p className="text-sm font-medium text-gray-900">Multi-Factor Authentication</p>
                  <p className="text-xs text-gray-500">Required for all accounts</p>
                </div>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${user.mfaEnrolled ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                  {user.mfaEnrolled ? "Enrolled" : "Setup Required"}
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">Session Timeout</p>
                  <p className="text-xs text-gray-500">Automatic after 30 minutes of inactivity</p>
                </div>
                <span className="text-xs font-medium text-gray-400">30 min</span>
              </div>
            </div>

            <div className="mt-4">
              <a
                href="/api/auth/login?returnTo=/dashboard/settings"
                className="text-sm text-blue-600 hover:underline font-medium"
              >
                Manage auth settings in Auth0 →
              </a>
            </div>
          </div>

          {/* Agency info */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-gray-400" /> Agency
            </h3>
            <dl className="space-y-3">
              {[
                ["Agency Name", user.agencyName],
                ["Your Role", user.role.replace(/_/g, " ")],
              ].map(([label, value]) => (
                <div key={label} className="flex gap-4 text-sm">
                  <dt className="w-32 text-gray-500 flex-shrink-0">{label}</dt>
                  <dd className="font-medium text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </main>
    </div>
  );
}
