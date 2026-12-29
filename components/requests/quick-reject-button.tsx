"use client";

import { useEffect, useState, useActionState } from "react";
import { useRouter } from "next/navigation";
import { XCircle } from "lucide-react";
import Modal from "@/components/shared/modal";
import { keepFormValues } from "@/components/shared/form-error-alert";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import Button from "@/components/ui/button";
import { rejectLeaveRequestAction } from "@/lib/leave/actions";
import { rejectOutOfficeRequestAction } from "@/lib/out-office/actions";

function RejectForm({
  requestType,
  requestId,
  onDone,
  onCancel,
}: {
  requestType: "LEAVE" | "OUT_OFFICE";
  requestId: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState(
    requestType === "LEAVE" ? rejectLeaveRequestAction : rejectOutOfficeRequestAction,
    {},
  );

  useEffect(() => {
    if (state.success) {
      onDone();
      router.refresh();
    }
  }, [state.success, onDone, router]);

  return (
    <form action={formAction} ref={keepFormValues} className="space-y-3">
      <input type="hidden" name="requestId" value={requestId} />
      <label className="block text-xs font-semibold text-slate-700">
        Lý do từ chối <span className="text-rose-600">*</span>
        <textarea
          name="rejectionReason"
          required
          minLength={5}
          maxLength={1000}
          rows={3}
          autoFocus
          placeholder="Vui lòng nhập lý do từ chối cụ thể (tối thiểu 5 ký tự)..."
          className="mt-1 block w-full rounded-lg border border-rose-300 p-2 text-sm font-normal text-slate-900 focus:outline-none focus:ring-1 focus:ring-rose-500"
        />
      </label>
      {state.error && <p className="text-xs text-rose-700">{state.error}</p>}
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Huỷ
        </Button>
        <PendingSubmitButton
          variant="danger"
          size="sm"
          icon={XCircle}
          pendingLabel="Đang xử lý..."
        >
          Xác nhận từ chối
        </PendingSubmitButton>
      </div>
    </form>
  );
}

/** Từ chối nhanh ngay trong danh sách: mở hộp thoại nhập lý do. */
export default function QuickRejectButton({
  requestType,
  requestId,
  employeeName,
}: {
  requestType: "LEAVE" | "OUT_OFFICE";
  requestId: string;
  employeeName: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center rounded-lg border border-rose-300 bg-white px-3 mouse:min-h-0 py-1.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
      >
        <XCircle className="mr-1 h-3.5 w-3.5" />
        Từ chối
      </button>
      <Modal
        open={open}
        onClose={close}
        size="sm"
        title={`Từ chối ${requestType === "LEAVE" ? "đơn nghỉ phép" : "đơn"} của ${employeeName}`}
        panelClassName="whitespace-normal text-left"
      >
        {/* Form mount lại mỗi lần mở để xoá lỗi và nội dung cũ. */}
        {open && (
          <RejectForm
            requestType={requestType}
            requestId={requestId}
            onDone={close}
            onCancel={close}
          />
        )}
      </Modal>
    </>
  );
}
