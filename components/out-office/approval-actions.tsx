"use client";

import {
  approveOutOfficeRequestAction,
  rejectOutOfficeRequestAction,
} from "@/lib/out-office/actions";
import { OutOfficeStatus } from "@/lib/out-office/workflow";
import RequestApprovalActions from "@/components/requests/approval-actions";

const LABELS = {
  approveButton: "Duyệt cho đi",
  approveSubmit: "Xác nhận cho ra ngoài",
  approvePending: "Đang xử lý...",
  rejectPending: "Đang từ chối...",
  approvePlaceholder: "VD: Đồng ý cho đi công tác...",
  rejectPlaceholder: "Vui lòng nhập lý do từ chối (tối thiểu 5 ký tự)...",
};

export default function OutOfficeApprovalActions({
  requestId,
  currentStatus,
}: {
  requestId: string;
  currentStatus: OutOfficeStatus;
}) {
  return (
    <RequestApprovalActions
      requestId={requestId}
      approveAction={approveOutOfficeRequestAction}
      rejectAction={rejectOutOfficeRequestAction}
      labels={LABELS}
      approveTone="slate"
      canAct={currentStatus === "PENDING"}
    />
  );
}
