import { requireAuth } from "@/lib/auth/permissions";
import DashboardShell from "@/components/dashboard/dashboard-shell";
import { getApprovalCounts } from "@/lib/dashboard/approval-counts";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth();
  const approvalCounts = await getApprovalCounts(user);

  return (
    <DashboardShell user={user} approvalCounts={approvalCounts}>
      {children}
    </DashboardShell>
  );
}
