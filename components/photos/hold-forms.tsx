"use client";

import { useActionState, useState } from "react";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import EmployeeCombobox from "@/components/shared/employee-combobox";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { holdPhotosAction, releasePhotosAction, type PhotoActionState } from "@/lib/photos/actions";

const fieldClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm";
const labelClass = "mb-1 block text-xs font-semibold text-slate-700";

export function HoldPhotosForm({ employees }: { employees: Array<{ id: string; full_name: string }> }) {
  const [userId, setUserId] = useState("");
  const [state, action] = useActionState(async (previous: PhotoActionState, formData: FormData) => {
    const result = await holdPhotosAction(previous, formData);
    if (result.success) setUserId("");
    return result;
  }, {});
  return (
    <form action={action}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_auto] sm:items-end">
        <div>
          <label htmlFor="hold-employee" className={labelClass}>Nhân viên</label>
          <EmployeeCombobox id="hold-employee" name="userId" users={employees} value={userId} onChange={setUserId} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="hold-reason" className={labelClass}>Lý do</label>
          <input id="hold-reason" name="reason" required maxLength={300} placeholder="Vd: khiếu nại công tháng 3" className={fieldClass} />
        </div>
        <PendingSubmitButton>Giữ ảnh</PendingSubmitButton>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function ReleasePhotosForm({ userId, name }: { userId: string; name: string }) {
  const [state, action] = useActionState(releasePhotosAction, {});
  return (
    <form action={action} className="shrink-0">
      <input type="hidden" name="userId" value={userId} />
      <ConfirmSubmitButton
        variant="secondary"
        title={`Thôi giữ ảnh của ${name}?`}
        message="Chỉ bấm khi khiếu nại đã giải quyết xong. Ảnh nào đã quá hạn sẽ bị xóa ở lần dọn tiếp theo và không khôi phục được."
        confirmLabel="Thôi giữ"
      >
        Thôi giữ
      </ConfirmSubmitButton>
      <Feedback state={state} />
    </form>
  );
}
