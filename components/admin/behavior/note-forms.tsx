"use client";

import { useActionState, useEffect, useRef } from "react";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import DateInput from "@/components/shared/date-input";
import { keepFormValues } from "@/components/shared/form-error-alert";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import {
  addBehaviorNoteAction,
  deleteBehaviorNoteAction,
  reviewBehaviorNoteAction,
  setAttendanceExemptionAction,
} from "@/lib/behavior/actions";
import { MAX_NOTE_LENGTH } from "@/lib/behavior/notes";

const fieldClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm";
const labelClass = "mb-1 block text-xs font-semibold text-slate-700";

export function AddNoteForm({ userId, today }: { userId: string; today: string }) {
  const [state, action] = useActionState(addBehaviorNoteAction, {});
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  // Lỗi thì giữ nguyên nội dung đang nhập; lưu xong mới xóa trống và đóng lại.
  useEffect(() => {
    if (!state.success) return;
    if (reasonRef.current) reasonRef.current.value = "";
    if (detailsRef.current) detailsRef.current.open = false;
  }, [state]);

  return (
    <>
      <details ref={detailsRef} className="rounded-xl border border-slate-200">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold text-emerald-800 mouse:min-h-10">
          Thêm ghi chú
        </summary>
        <form ref={keepFormValues} action={action} className="grid gap-3 border-t border-slate-100 p-3 sm:grid-cols-2">
          <input type="hidden" name="userId" value={userId} />
          <div>
            <label htmlFor="note-talked-on" className={labelClass}>Đã trao đổi ngày</label>
            <DateInput id="note-talked-on" name="talkedOn" defaultValue={today} max={today} required className={fieldClass} />
          </div>
          <div>
            <label htmlFor="note-review-on" className={labelClass}>Hẹn xem lại ngày (không bắt buộc)</label>
            <DateInput id="note-review-on" name="reviewOn" className={fieldClass} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="note-reason" className={labelClass}>Lý do và nội dung trao đổi</label>
            <textarea
              ref={reasonRef}
              id="note-reason"
              name="reason"
              required
              maxLength={MAX_NOTE_LENGTH}
              rows={3}
              className={fieldClass}
            />
          </div>
          <div className="sm:col-span-2">
            <PendingSubmitButton className="w-full sm:w-auto">Lưu ghi chú</PendingSubmitButton>
          </div>
        </form>
      </details>
      <Feedback state={state} />
    </>
  );
}

export function NoteActions({ id, canReview }: { id: string; canReview: boolean }) {
  const [reviewState, reviewAction] = useActionState(reviewBehaviorNoteAction, {});
  const [deleteState, deleteAction] = useActionState(deleteBehaviorNoteAction, {});
  return (
    <>
      <div className="mt-2 flex flex-wrap gap-2">
        {canReview && (
          <form action={reviewAction}>
            <input type="hidden" name="id" value={id} />
            <PendingSubmitButton variant="secondary" size="sm">Đã xem lại</PendingSubmitButton>
          </form>
        )}
        <form action={deleteAction}>
          <input type="hidden" name="id" value={id} />
          <ConfirmSubmitButton
            variant="ghost"
            title="Xóa ghi chú này?"
            message="Ghi chú sẽ mất hẳn, không lấy lại được."
            confirmLabel="Xóa"
            pendingLabel="Đang xóa..."
          >
            Xóa
          </ConfirmSubmitButton>
        </form>
      </div>
      <Feedback state={reviewState.error ? reviewState : deleteState} />
    </>
  );
}

export function ExemptionForm({ userId, isExempt }: { userId: string; isExempt: boolean }) {
  const [state, action] = useActionState(setAttendanceExemptionAction, {});
  return (
    <form action={action} className="mt-2">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="exempt" value={String(!isExempt)} />
      <PendingSubmitButton variant="secondary" size="sm">
        {isExempt ? "Đối chiếu lại người này" : "Không đối chiếu người này"}
      </PendingSubmitButton>
      <Feedback state={state} />
    </form>
  );
}
