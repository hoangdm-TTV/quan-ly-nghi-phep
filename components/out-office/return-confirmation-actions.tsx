"use client";

import { useFormState, useFormStatus } from "react-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import {
  confirmOutOfficeReturnAction,
  type OutOfficeActionState,
} from "@/lib/out-office/actions";

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 sm:min-h-0"
    >
      {pending ? (
        <>
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          Đang xác nhận...
        </>
      ) : (
        <>
          <CheckCircle2 className="mr-1.5 h-4 w-4" />
          Xác nhận đã quay lại
        </>
      )}
    </button>
  );
}

export default function ReturnConfirmationActions({
  requestId,
}: {
  requestId: string;
}) {
  const initialState: OutOfficeActionState = {};
  const [state, formAction] = useFormState(
    confirmOutOfficeReturnAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="requestId" value={requestId} />
      <div>
        <label
          htmlFor={`return-confirmation-comment-${requestId}`}
          className="mb-1 block text-xs font-medium text-slate-800"
        >
          Ghi chú (tùy chọn)
        </label>
        <textarea
          id={`return-confirmation-comment-${requestId}`}
          name="comment"
          rows={2}
          maxLength={1000}
          placeholder="Ví dụ: Nhân viên về trễ 15 phút"
          className="block w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
        />
      </div>
      {state.error && (
        <div className="flex items-center rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
          <AlertCircle className="mr-1.5 h-4 w-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}
      {state.success && (
        <p className="text-xs font-medium text-emerald-700">
          Đã xác nhận nhân viên quay lại.
        </p>
      )}
      <ConfirmButton />
    </form>
  );
}
