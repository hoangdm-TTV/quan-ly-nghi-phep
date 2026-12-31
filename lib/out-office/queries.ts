/**
 * Điểm import chung cho các truy vấn đọc đơn ra ngoài / đi muộn / về sớm; mỗi nhóm nằm ở một file trong
 * ./queries/. Thêm cột cho mọi danh sách thì sửa ./queries/select.ts và ./queries/types.ts.
 */
export { getOutOfficeViewAccess } from "./queries/access";
export { getOutOfficeApprovalHistory, getOutOfficeRequestById } from "./queries/detail";
export {
  countVisibleOutOfficeRequests,
  getOngoingOutings,
  getVisibleOutOfficeRequests,
  type OngoingOuting,
} from "./queries/personal";
export {
  getPendingOutOfficeApprovalCount,
  getPendingOutOfficeApprovalSummary,
  getPendingOutOfficeDepartureConfirmationCount,
  getPendingOutOfficeDepartureConfirmations,
  getPendingOutOfficeRequestsForApprover,
  getPendingOutOfficeReturnConfirmationCount,
  getPendingOutOfficeReturnConfirmations,
  pendingOutOfficeQueuesSql,
} from "./queries/queues";
export {
  countScopedOutOfficeRequests,
  getScopedOutOfficeRequests,
  type ScopedOutOfficeFilter,
} from "./queries/scoped";
export type { OutOfficeApprovalRecord, OutOfficeDetail } from "./queries/types";
