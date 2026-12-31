"use client";

import { useActionState } from "react";
import { deleteEmployeeAction } from "@/lib/admin/actions";
import type { HrUserRow } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

export default function DeleteEmployeeForm({ employee }: { employee: HrUserRow }) {
  const [state, action] = useActionState(deleteEmployeeAction, {});
  return (
    <form
      action={action}
      className="mt-4 border-t border-rose-100 pt-3"
    >
      <input type="hidden" name="id" value={employee.id} />
      <ConfirmSubmitButton
        variant="secondary"
        className="w-full border-rose-300 text-rose-700 hover:bg-rose-50 sm:w-auto"
        title={`Xóa vĩnh viễn hồ sơ ${employee.full_name}?`}
        message="Nếu đã có đơn hoặc dữ liệu chấm công, hệ thống sẽ giữ hồ sơ và yêu cầu khóa tài khoản."
        confirmLabel="Xóa vĩnh viễn"
      >
        Xóa vĩnh viễn nếu chưa phát sinh dữ liệu
      </ConfirmSubmitButton>
      <Feedback state={state} />
    </form>
  );
}
