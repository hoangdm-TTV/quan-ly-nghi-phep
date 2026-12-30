"use client";

import { useActionState } from "react";
import Feedback from "@/components/admin/hr/feedback";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { saveHourlyAdjustmentAction } from "@/lib/hourly-checks/actions";

const fieldClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm";

/** Admin sửa số giờ công bị trừ của một người trong một ngày; để trống là theo số ứng dụng tính. */
export default function AdjustmentForm({
  userId,
  date,
  adjustment,
}: {
  userId: string;
  date: string;
  adjustment: { hours: number; note: string } | null;
}) {
  const [state, action] = useActionState(saveHourlyAdjustmentAction, {});
  const id = `hourly-adjust-${userId}`;
  return (
    <form key={adjustment ? `${adjustment.hours} ${adjustment.note}` : "none"} action={action}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="date" value={date} />
      <div className="grid gap-2 sm:grid-cols-[9rem_1fr_auto] sm:items-end">
        <div>
          <label htmlFor={`${id}-hours`} className="mb-1 block text-xs font-semibold text-slate-700">Số giờ trừ</label>
          <input
            id={`${id}-hours`} name="hours" type="number" inputMode="decimal" min={0} max={12} step={0.5}
            defaultValue={adjustment?.hours ?? ""} placeholder="Theo ứng dụng" className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor={`${id}-note`} className="mb-1 block text-xs font-semibold text-slate-700">Lý do</label>
          <input id={`${id}-note`} name="note" maxLength={300} defaultValue={adjustment?.note} className={fieldClass} />
        </div>
        <PendingSubmitButton variant="secondary">Lưu</PendingSubmitButton>
      </div>
      <Feedback state={state} />
    </form>
  );
}
