"use client";

import { useFormState } from "react-dom";
import { deleteEmployeeAction } from "@/lib/admin/actions";
import type { HrUserRow } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";

export default function DeleteEmployeeForm({ employee }: { employee: HrUserRow }) {
  const [state, action] = useFormState(deleteEmployeeAction, {});
  return (
    <form
      action={action}
      className="mt-4 border-t border-rose-100 pt-3"
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Xóa vĩnh viễn hồ sơ ${employee.full_name}? Nếu đã có đơn liên quan, hệ thống sẽ giữ hồ sơ và yêu cầu khóa tài khoản.`,
          )
        )
          event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={employee.id} />
      <button className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700">
        Xóa vĩnh viễn nếu chưa phát sinh dữ liệu
      </button>
      <Feedback state={state} />
    </form>
  );
}
