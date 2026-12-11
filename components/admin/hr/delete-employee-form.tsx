"use client";

import { useFormState } from "react-dom";
import { deleteEmployeeAction } from "@/lib/admin/actions";
import type { HrUserRow } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

export default function DeleteEmployeeForm({ employee }: { employee: HrUserRow }) {
  const [state, action] = useFormState(deleteEmployeeAction, {});
  return (
    <form
      action={action}
      className="mt-4 border-t border-rose-100 pt-3"
    >
      <input type="hidden" name="id" value={employee.id} />
      <ConfirmSubmitButton
        className="min-h-11 w-full rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 sm:min-h-10 sm:w-auto"
        title={`Xóa vĩnh viễn hồ sơ ${employee.full_name}?`}
        message="Nếu đã có đơn liên quan, hệ thống sẽ giữ hồ sơ và yêu cầu khóa tài khoản."
        confirmLabel="Xóa vĩnh viễn"
      >
        Xóa vĩnh viễn nếu chưa phát sinh dữ liệu
      </ConfirmSubmitButton>
      <Feedback state={state} />
    </form>
  );
}
