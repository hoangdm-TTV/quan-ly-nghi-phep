"use client";

import { useEffect, useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { cancelCompletedLeaveRequestAction } from "@/lib/leave/actions";
import { cancelCompletedOutOfficeRequestAction } from "@/lib/out-office/actions";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <ConfirmSubmitButton
      disabled={pending}
      className="min-h-11 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 sm:min-h-0"
      title="Huỷ đơn đã hoàn tất?"
      message="Đơn chuyển sang “Đã huỷ”, người nộp nhận thông báo kèm lý do. Không thể hoàn tác trên giao diện."
      confirmLabel="Huỷ đơn"
    >
      {pending ? "Đang huỷ..." : "Xác nhận huỷ đơn"}
    </ConfirmSubmitButton>
  );
}

/** Kế toán huỷ đơn đã hoàn tất: nhập lý do, xác nhận, đơn chuyển sang "Đã huỷ". */
export default function CancelCompletedRequest({
  requestType,
  requestId,
}: {
  requestType: "LEAVE" | "OUT_OFFICE";
  requestId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(
    requestType === "LEAVE"
      ? cancelCompletedLeaveRequestAction
      : cancelCompletedOutOfficeRequestAction,
    {},
  );

  useEffect(() => {
    if (state.success) router.refresh();
  }, [state.success, router]);

  return (
    <section className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-rose-950">Huỷ đơn đã hoàn tất</h3>
        <p className="mt-1 text-xs text-rose-900">
          Dành cho Kế toán khi đơn không còn đúng thực tế. Đơn chuyển sang “Đã
          huỷ”, không tính vào ngày phép và thống kê; người nộp sẽ nhận thông
          báo kèm lý do. Không thể hoàn tác trên giao diện.
        </p>
      </div>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-700 sm:min-h-0"
        >
          Huỷ đơn
        </button>
      ) : (
        <form
          action={formAction}
          className="space-y-3"
        >
          <input type="hidden" name="requestId" value={requestId} />
          <label className="block text-xs font-semibold text-slate-700">
            Lý do huỷ
            <textarea
              name="cancelReason"
              required
              minLength={5}
              maxLength={1000}
              rows={3}
              placeholder="Ví dụ: Nhân viên vẫn đi làm trong ngày đã xin nghỉ..."
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-normal"
            />
          </label>
          {state.error && <p className="text-xs text-rose-700">{state.error}</p>}
          <div className="flex flex-wrap gap-2">
            <SubmitButton />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 sm:min-h-0"
            >
              Đóng
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
