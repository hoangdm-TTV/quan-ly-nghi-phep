"use client";

import { useState, useActionState } from "react";
import { CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { keepFormValues } from "@/components/shared/form-error-alert";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import Button from "@/components/ui/button";

export type ApprovalActionState = {
  success?: boolean;
  error?: string;
};

type ApprovalServerAction = (
  prevState: ApprovalActionState,
  formData: FormData,
) => Promise<ApprovalActionState>;

export type ApprovalActionsLabels = {
  approveButton: string;
  approveSubmit: string;
  approvePending: string;
  rejectPending: string;
  approvePlaceholder: string;
  rejectPlaceholder: string;
};

type ApprovalActionsProps = {
  requestId: string;
  approveAction: ApprovalServerAction;
  rejectAction: ApprovalServerAction;
  labels: ApprovalActionsLabels;
  /** "emerald": form duyệt nền xanh; "slate": form duyệt nền xám. */
  approveTone?: "emerald" | "slate";
  /** false thì ẩn nút Phê duyệt/Từ chối (vd: đơn không còn ở trạng thái chờ). */
  canAct?: boolean;
};

const APPROVE_TONES = {
  emerald: {
    form: "bg-emerald-50/60 border-emerald-200",
    label: "text-emerald-900",
    input: "border-emerald-300 focus:ring-emerald-500",
  },
  slate: {
    form: "bg-slate-50 border-slate-200",
    label: "text-slate-800",
    input: "border-slate-300 focus:ring-blue-500",
  },
} as const;

function ErrorBox({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="flex items-center p-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
      <AlertCircle className="w-4 h-4 mr-1.5 flex-shrink-0" />
      <span>{message}</span>
    </div>
  );
}

const initialState: ApprovalActionState = {};

export default function RequestApprovalActions({
  requestId,
  approveAction,
  rejectAction,
  labels,
  approveTone = "emerald",
  canAct = true,
}: ApprovalActionsProps) {
  const [mode, setMode] = useState<"idle" | "approve" | "reject">("idle");
  const [approveState, approveFormAction] = useActionState(approveAction, initialState);
  const [rejectState, rejectFormAction] = useActionState(rejectAction, initialState);
  const toneClass = APPROVE_TONES[approveTone];

  return (
    <div
      className="space-y-3"
      onKeyDown={(event) => {
        // Đang gõ dấu tiếng Việt: Escape chỉ huỷ chữ đang gõ.
        if (event.key === "Escape" && !event.nativeEvent.isComposing) setMode("idle");
      }}
    >
      <ErrorBox message={approveState.error} />
      <ErrorBox message={rejectState.error} />

      {mode === "idle" && (
        <div className="flex items-center gap-2">
          {canAct && (
            <>
              <button
                onClick={() => setMode("approve")}
                className="inline-flex min-h-11 flex-1 items-center justify-center px-4 py-2.5 text-xs font-semibold rounded-lg mouse:min-h-0 sm:flex-none sm:py-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                {labels.approveButton}
              </button>
              <button
                onClick={() => setMode("reject")}
                className="inline-flex min-h-11 flex-1 items-center justify-center px-4 py-2.5 text-xs font-semibold rounded-lg mouse:min-h-0 sm:flex-none sm:py-1.5 text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors"
              >
                <XCircle className="w-3.5 h-3.5 mr-1.5" />
                Từ chối
              </button>
            </>
          )}
        </div>
      )}

      {mode === "approve" && (
        <form
          action={approveFormAction}
          ref={keepFormValues}
          className={`p-3 border rounded-lg space-y-2.5 ${toneClass.form}`}
        >
          <input type="hidden" name="requestId" value={requestId} />
          <div>
            <label className={`block text-xs font-medium mb-1 ${toneClass.label}`}>
              Ghi chú phê duyệt (tùy chọn):
            </label>
            <input
              type="text"
              name="comment"
              placeholder={labels.approvePlaceholder}
              className={`block w-full px-2.5 py-1.5 border rounded-md text-xs text-slate-900 focus:outline-none focus:ring-1 ${toneClass.input}`}
            />
          </div>
          <div className="flex items-center gap-2">
            <PendingSubmitButton
              size="sm"
              icon={CheckCircle2}
              pendingLabel={labels.approvePending}
              autoFocus
            >
              {labels.approveSubmit}
            </PendingSubmitButton>
            <Button variant="ghost" size="sm" onClick={() => setMode("idle")}>
              Hủy
            </Button>
          </div>
        </form>
      )}

      {mode === "reject" && (
        <form
          action={rejectFormAction}
          ref={keepFormValues}
          className="p-3 bg-rose-50/60 border border-rose-200 rounded-lg space-y-2.5"
        >
          <input type="hidden" name="requestId" value={requestId} />
          <div>
            <label className="block text-xs font-medium text-rose-900 mb-1">
              Lý do từ chối <span className="text-rose-600">*</span>:
            </label>
            <textarea
              name="rejectionReason"
              required
              autoFocus
              rows={2}
              placeholder={labels.rejectPlaceholder}
              className="block w-full px-2.5 py-1.5 border border-rose-300 rounded-md text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-rose-500"
            ></textarea>
          </div>
          <div className="flex items-center gap-2">
            <PendingSubmitButton
              variant="danger"
              size="sm"
              icon={XCircle}
              pendingLabel={labels.rejectPending}
            >
              Xác nhận từ chối
            </PendingSubmitButton>
            <Button variant="ghost" size="sm" onClick={() => setMode("idle")}>
              Hủy
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
