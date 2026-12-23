import { SafeUser } from "@/lib/types/user";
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

export interface ApprovalCounts {
  leave: number;
  outOffice: number;
  outOfficeReturns: number;
  outOfficeDepartures: number;
}

/**
 * Số đơn chờ xử lý cho badge menu. Dùng ở layout và ở `/api/approval-counts`
 * (client hỏi định kỳ để biết có cần `router.refresh()` hay không).
 */
export async function getApprovalCounts(
  user: SafeUser,
): Promise<ApprovalCounts> {
  const [leave, outOffice, outOfficeReturns, outOfficeDepartures] =
    await Promise.all([
      canApproveWorkflowRequests(user) ? getPendingLeaveApprovalCount(user) : 0,
      canApproveOutOfficeRequests(user)
        ? getPendingOutOfficeApprovalCount(user)
        : 0,
      canConfirmOutOfficeReturns(user)
        ? getPendingOutOfficeReturnConfirmationCount(user)
        : 0,
      canConfirmOutOfficeDepartures(user)
        ? getPendingOutOfficeDepartureConfirmationCount(user)
        : 0,
    ]);
  return { leave, outOffice, outOfficeReturns, outOfficeDepartures };
}
