"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FolderOpen,
  Users,
  Building2,
  FileText,
  ShieldCheck,
  Settings,
  LogOut,
  Bell,
  ChevronRight,
  UserCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { useUser } from "@auth0/nextjs-auth0/client";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  adminOnly?: boolean;
}

const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/cases", label: "Cases", icon: FolderOpen },
  { href: "/dashboard/clients", label: "Clients", icon: Users },
  { href: "/dashboard/carriers", label: "Carriers", icon: Building2 },
  { href: "/dashboard/templates", label: "Form Templates", icon: FileText, adminOnly: true },
  { href: "/dashboard/audit", label: "Audit Log", icon: ShieldCheck, adminOnly: true },
  { href: "/dashboard/users", label: "Team", icon: UserCircle, adminOnly: true },
];

interface SidebarProps {
  pendingCount?: number;
  role?: string;
  agencyName?: string;
}

export function Sidebar({ pendingCount = 0, role = "AGENT", agencyName = "Your Agency" }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useUser();

  const isAdmin = role === "SUPER_ADMIN" || role === "AGENCY_ADMIN";

  return (
    <div className="flex h-full w-60 flex-col bg-slate-900 text-slate-100">
      {/* Logo */}
      <div className="flex h-14 items-center gap-2.5 border-b border-slate-800 px-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500">
          <FileText className="h-4 w-4 text-white" />
        </div>
        <div>
          <span className="text-sm font-semibold text-white">PolicyPull</span>
          <p className="text-[10px] text-slate-500 leading-none mt-0.5 truncate max-w-[120px]">{agencyName}</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {navItems
          .filter((item) => !item.adminOnly || isAdmin)
          .map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                )}
              >
                <Icon className="h-4 w-4 flex-shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.label === "Cases" && pendingCount > 0 && (
                  <Badge
                    variant={isActive ? "secondary" : "info"}
                    className="h-4 min-w-4 px-1 text-[10px]"
                  >
                    {pendingCount}
                  </Badge>
                )}
                {isActive && <ChevronRight className="h-3 w-3 opacity-50" />}
              </Link>
            );
          })}
      </nav>

      {/* Bottom section */}
      <div className="border-t border-slate-800 p-2 space-y-0.5">
        <Link
          href="/dashboard/settings"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
        >
          <Settings className="h-4 w-4" />
          Settings
        </Link>

        <a
          href="/api/auth/logout"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </a>

        {/* User pill */}
        <div className="mt-2 flex items-center gap-2.5 rounded-lg bg-slate-800/60 px-3 py-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/20 text-blue-400 text-xs font-semibold flex-shrink-0">
            {user?.name?.charAt(0).toUpperCase() ?? "A"}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-slate-200 truncate">
              {user?.name ?? "Agent"}
            </p>
            <p className="text-[10px] text-slate-500 truncate">{role?.replace("_", " ")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
