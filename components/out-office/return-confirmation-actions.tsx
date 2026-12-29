"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown } from "lucide-react";
import { keepFormValues } from "@/components/shared/form-error-alert";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import {
  confirmOutOfficeReturnAction,
  type OutOfficeActionState,
} from "@/lib/out-office/actions";

const fieldClassName =
  "block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600";

/** Thường chỉ cần một chạm (lấy giờ hiện tại); nhập giờ khác hoặc ghi chú thì mở phần bên dưới. */
export default function ReturnConfirmationActions({
  requestId,
}: {
  requestId: string;
}) {
  const initialState: OutOfficeActionState = {};
  const [state, formAction] = useActionState(
    confirmOutOfficeReturnAction,
    initialState,
  );

  return (
    <form action={formAction} ref={keepFormValues} className="space-y-2">
      <input type="hidden" name="requestId" value={requestId} />
      {state.error && (
        <div role="alert" className="flex items-center rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
          <AlertCircle className="mr-1.5 h-4 w-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}
      {state.success && (
        <p role="status" className="text-xs font-medium text-emerald-700">
          Đã xác nhận nhân viên quay lại.
        </p>
      )}
      <PendingSubmitButton
        icon={CheckCircle2}
        pendingLabel="Đang xác nhận..."
        className="w-full"
      >
        Xác nhận đã quay lại
      </PendingSubmitButton>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 mouse:min-h-8 [&::-webkit-details-marker]:hidden">
          Về vào giờ khác hoặc thêm ghi chú
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="space-y-3 rounded-xl bg-slate-50 p-3">
          <div>
            <label
              htmlFor={`return-confirmation-time-${requestId}`}
              className="mb-1 block text-xs font-medium text-slate-800"
            >
              Giờ về thực tế (bỏ trống = giờ hiện tại)
            </label>
            <input
              id={`return-confirmation-time-${requestId}`}
              type="datetime-local"
              name="returnAt"
              className={`${fieldClassName} min-h-11 mouse:min-h-10`}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Chỉ nhập khi xác nhận muộn; nhập giờ khác giờ hiện tại thì bắt buộc ghi lý do.
            </p>
          </div>
          <div>
            <label
              htmlFor={`return-confirmation-comment-${requestId}`}
              className="mb-1 block text-xs font-medium text-slate-800"
            >
              Ghi chú / lý do chỉnh giờ
            </label>
            <textarea
              id={`return-confirmation-comment-${requestId}`}
              name="comment"
              rows={2}
              maxLength={1000}
              placeholder="Ví dụ: Nhân viên về trễ 15 phút"
              className={fieldClassName}
            />
          </div>
        </div>
      </details>
    </form>
  );
}
