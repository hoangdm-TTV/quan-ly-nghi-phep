/**
 * Điểm import chung cho các server action ra ngoài / đi muộn / về sớm; mỗi use-case nằm ở một file
 * trong ./actions/. File này không khai báo "use server": từng file bên dưới tự khai báo và chỉ
 * export đúng action của nó (mọi hàm export từ file "use server" đều gọi được từ trình duyệt).
 */
export type { OutOfficeActionState } from "./action-state";
export { approveOutOfficeRequestAction } from "./actions/approve-request";
export { cancelApprovedEarlyDepartureAction } from "./actions/cancel-approved-early-departure";
export { cancelOutOfficeByTeamLeadAction } from "./actions/cancel-by-team-lead";
export { cancelCompletedOutOfficeRequestAction } from "./actions/cancel-completed-request";
export { cancelPendingOutOfficeRequestAction } from "./actions/cancel-pending-request";
export { confirmOutOfficeDepartureAction } from "./actions/confirm-departure";
export { confirmOutOfficeReturnAction } from "./actions/confirm-return";
export { confirmReturnByPhotoAction } from "./actions/confirm-return-by-photo";
export { convertEarlyDepartureToOutingAction } from "./actions/convert-early-departure";
export { createOutOfficeRequestAction } from "./actions/create-request";
export { rejectOutOfficeRequestAction } from "./actions/reject-request";
export { updatePendingOutOfficeRequestAction } from "./actions/update-request";
