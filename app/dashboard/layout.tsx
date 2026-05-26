import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Sidebar } from "@/components/layout/Sidebar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  // Get pending review count for sidebar badge
  const pendingCount = await db.case.count({
    where: {
      agencyId: user.agencyId,
      status: "READY_FOR_REVIEW",
    },
  });

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      <Sidebar
        pendingCount={pendingCount}
        role={user.role}
        agencyName={user.agencyName}
      />
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {children}
      </div>
    </div>
  );
}
