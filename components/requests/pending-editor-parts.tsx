import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

/** Các phần giống nhau của khung sửa / hủy đơn đang chờ (nghỉ phép và ra ngoài). */

type ActionResult = { success?: boolean; error?: string };

export function ReasonField({ defaultValue }: { defaultValue: string | null }) {
  return (
    <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
      Lý do
      <textarea
        required
        minLength={5}
        maxLength={1000}
        name="reason"
        defaultValue={defaultValue || ""}
        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white min-h-11 p-2 mouse:min-h-0"
      />
    </label>
  );
}

export function EditFeedback({ state, savedMessage }: { state: ActionResult; savedMessage: string }) {
  return (
    <>
      {state.error && (
        <p className="text-xs text-rose-700 sm:col-span-2">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="text-xs text-emerald-700 sm:col-span-2">
          {savedMessage}
        </p>
      )}
    </>
  );
}

export function CancelPendingForm({
  requestId,
  state,
  action,
  title,
  message,
  confirmLabel,
  buttonLabel,
}: {
  requestId: string;
  state: ActionResult;
  action: (formData: FormData) => void;
  title: string;
  message: string;
  confirmLabel: string;
  buttonLabel: string;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="requestId" value={requestId} />
      {state.error && (
        <p className="mb-2 text-xs text-rose-700">{state.error}</p>
      )}
      <ConfirmSubmitButton
        variant="secondary"
        className="border-rose-300 text-rose-700 hover:bg-rose-50"
        title={title}
        message={message}
        confirmLabel={confirmLabel}
      >
        {buttonLabel}
      </ConfirmSubmitButton>
    </form>
  );
}
