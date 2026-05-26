import { redirect } from "next/navigation";
import { getSession } from "@auth0/nextjs-auth0";
import Link from "next/link";
import { ShieldCheck, FileText, Users, BarChart3 } from "lucide-react";

export default async function LoginPage() {
  const session = await getSession();
  if (session?.user) redirect("/dashboard");

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex">
      {/* Left panel — branding */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-500 rounded-lg flex items-center justify-center">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <span className="text-white text-xl font-semibold tracking-tight">PolicyPull</span>
          </div>
        </div>

        <div className="space-y-8">
          <div>
            <h1 className="text-4xl font-bold text-white leading-tight">
              Replacement &<br />surrender paperwork,<br />automated.
            </h1>
            <p className="mt-4 text-slate-400 text-lg leading-relaxed">
              The operational platform built exclusively for licensed insurance agents
              managing high-volume policy replacements.
            </p>
          </div>

          <div className="space-y-4">
            {[
              { icon: ShieldCheck, text: "HIPAA-grade security with AES-256 encryption" },
              { icon: FileText, text: "AI-assisted carrier form autofill" },
              { icon: Users, text: "Multi-user agency collaboration" },
              { icon: BarChart3, text: "Full compliance audit trail" },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3 text-slate-300">
                <div className="w-8 h-8 bg-blue-500/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Icon className="w-4 h-4 text-blue-400" />
                </div>
                <span className="text-sm">{text}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-slate-600 text-xs">
          © {new Date().getFullYear()} PolicyPull. For licensed agents only.
        </p>
      </div>

      {/* Right panel — login */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8 justify-center">
            <div className="w-9 h-9 bg-blue-500 rounded-lg flex items-center justify-center">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <span className="text-white text-xl font-semibold">PolicyPull</span>
          </div>

          <div className="bg-white rounded-2xl shadow-2xl p-8">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900">Welcome back</h2>
              <p className="mt-1 text-sm text-gray-500">
                Sign in to your agency account
              </p>
            </div>

            <Link
              href="/api/auth/login"
              className="w-full flex items-center justify-center gap-3 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-xl transition-colors duration-150"
            >
              <ShieldCheck className="w-4 h-4" />
              Continue with Auth0
            </Link>

            <div className="mt-6 p-4 bg-slate-50 rounded-xl border border-slate-100">
              <p className="text-xs text-slate-500 leading-relaxed">
                <span className="font-semibold text-slate-700">Secure access only.</span>{" "}
                Multi-factor authentication is required for all accounts. Session expires after
                30 minutes of inactivity.
              </p>
            </div>

            <p className="mt-6 text-center text-xs text-gray-400">
              Access restricted to authorized agency personnel.{" "}
              <a href="mailto:support@policypull.com" className="text-blue-600 hover:underline">
                Contact support
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
