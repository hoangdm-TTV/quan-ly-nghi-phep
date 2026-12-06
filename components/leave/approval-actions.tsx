"use client";

import {
  approveLeaveRequestAction,
  rejectLeaveRequestAction,
} from "@/lib/leave/actions";
import RequestApprovalActions from "@/components/requests/approval-actions";

const LABELS = {
  approveButton: "Phê duyệt",
  approveSubmit: "Xác nhận duyệt",
  approvePending: "Đang duyệt...",
  rejectPending: "Đang xử lý...",
  approvePlaceholder: "VD: Đồng ý cho nghỉ phép...",
  rejectPlaceholder: "Vui lòng nhập lý do từ chối cụ thể (tối thiểu 5 ký tự)...",
};

export default function ApprovalActions({ requestId }: { requestId: string }) {
  return (
    <RequestApprovalActions
      requestId={requestId}
      approveAction={approveLeaveRequestAction}
      rejectAction={rejectLeaveRequestAction}
      labels={LABELS}
      approveTone="emerald"
    />
  );
}
