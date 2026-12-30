import { requireAuth } from "@/lib/auth/permissions";
import DashboardShell from "@/components/dashboard/dashboard-shell";
import { getApprovalCounts } from "@/lib/dashboard/approval-counts";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { getOwnHourlyMember } from "@/lib/hourly-checks/queries";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth();
  const [approvalCounts, hourlyMember] = await Promise.all([getApprovalCounts(user), getOwnHourlyMember(user.id)]);

  // Chưa tới ngày áp dụng thì chưa hiện mục chấm công theo giờ.
  const hasHourlyCheck = hourlyMember !== null && hourlyMember.starts_on <= getVietnamCurrentDate();

  return (
    <DashboardShell user={user} approvalCounts={approvalCounts} hasHourlyCheck={hasHourlyCheck}>
      {children}
    </DashboardShell>
  );
}
