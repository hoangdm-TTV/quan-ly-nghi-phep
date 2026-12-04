import { requireAuth } from "@/lib/auth/permissions";
import DashboardShell from "@/components/dashboard/dashboard-shell";
import {
  canApproveWorkflowRequests,
  canApproveOutOfficeRequests,
  canConfirmOutOfficeReturns,
  canConfirmOutOfficeDepartures,
} from "@/lib/auth/roles";
import { getPendingLeaveApprovalCount } from "@/lib/leave/queries";
import {
  getPendingOutOfficeApprovalCount,
  getPendingOutOfficeReturnConfirmationCount,
  getPendingOutOfficeDepartureConfirmationCount,
} from "@/lib/out-office/queries";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth();
  const [
    pendingLeaveCount,
    pendingOutOfficeCount,
    pendingOutOfficeReturnCount,
    pendingOutOfficeDepartureCount,
  ] = await Promise.all([
    canApproveWorkflowRequests(user.role)
      ? getPendingLeaveApprovalCount(user)
      : Promise.resolve(0),
    canApproveOutOfficeRequests(user.role)
      ? getPendingOutOfficeApprovalCount(user)
      : Promise.resolve(0),
    canConfirmOutOfficeReturns(user.role)
      ? getPendingOutOfficeReturnConfirmationCount(user)
      : Promise.resolve(0),
    canConfirmOutOfficeDepartures(user.role)
      ? getPendingOutOfficeDepartureConfirmationCount(user)
      : Promise.resolve(0),
  ]);

  return (
    <DashboardShell
      user={user}
      approvalCounts={{
        leave: pendingLeaveCount,
        outOffice: pendingOutOfficeCount,
        outOfficeReturns: pendingOutOfficeReturnCount,
        outOfficeDepartures: pendingOutOfficeDepartureCount,
      }}
    >
      {children}
    </DashboardShell>
  );
}
