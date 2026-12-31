"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import { deleteHourlyCheckAction, type HourlyActionState } from "@/lib/hourly-checks/actions";

/** Admin xóa hẳn một lần chấm; xóa xong thì gọi `onDeleted` để đóng khung ảnh. */
export default function DeleteCheckForm({ id, takenAt, clock, onDeleted }: {
  id: string;
  takenAt: string;
  clock: string;
  onDeleted: () => void;
}) {
  const [state, action] = useActionState(async (previous: HourlyActionState, formData: FormData) => {
    const result = await deleteHourlyCheckAction(previous, formData);
    if (result.success) onDeleted();
    return result;
  }, {});
  return (
    <form action={action} className="border-t border-slate-200 pt-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="takenAt" value={takenAt} />
      <ConfirmSubmitButton
        variant="secondary"
        className="text-rose-700"
        title={`Xóa lần chấm lúc ${clock}?`}
        message="Ảnh, giờ chấm và vị trí bị xóa hẳn, không khôi phục được và ảnh này không dùng để chấm lại được. Khung giờ này trở lại chưa chấm nên số giờ trừ có thể thay đổi."
        confirmLabel="Xóa lần chấm"
        pendingLabel="Đang xóa..."
      >
        <Trash2 className="h-4 w-4" aria-hidden />
        Xóa lần chấm
      </ConfirmSubmitButton>
      <Feedback state={state} />
    </form>
  );
}
