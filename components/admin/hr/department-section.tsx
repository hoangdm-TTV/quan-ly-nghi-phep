"use client";

import { useFormState } from "react-dom";
import {
  createDepartmentAction,
  deleteDepartmentAction,
  updateDepartmentAction,
} from "@/lib/admin/actions";
import type { HrDepartment } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

export function DepartmentForm() {
  const [state, action] = useFormState(createDepartmentAction, {});
  return (
    <form action={action} className="flex flex-wrap gap-2">
      <input
        name="name"
        required
        minLength={2}
        maxLength={255}
        placeholder="Tên phòng ban"
        className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
      />
      <button className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">
        Thêm
      </button>
      <div className="basis-full empty:hidden">
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function DepartmentRow({ department }: { department: HrDepartment }) {
  const [editState, editAction] = useFormState(updateDepartmentAction, {});
  const [deleteState, deleteAction] = useFormState(deleteDepartmentAction, {});
  return (
    <details className="border-b border-slate-100 last:border-0">
      <summary className="cursor-pointer py-2.5 text-sm font-medium text-slate-700">
        {department.name}
      </summary>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <form action={editAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={department.id} />
          <input
            name="name"
            defaultValue={department.name}
            className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
          />
          <button className="min-h-11 rounded bg-slate-800 px-3 py-2 text-sm text-white sm:min-h-0">
            Đổi tên
          </button>
          <div className="basis-full empty:hidden">
            <Feedback state={editState} />
          </div>
        </form>
        <form action={deleteAction}>
          <input type="hidden" name="id" value={department.id} />
          <ConfirmSubmitButton
            className="min-h-11 rounded border border-rose-300 px-3 py-2 text-sm text-rose-700 sm:min-h-0"
            title={`Xóa phòng ban "${department.name}"?`}
            message="Chỉ xóa được khi phòng ban chưa được sử dụng."
            confirmLabel="Xóa phòng ban"
          >
            Xóa nếu chưa được sử dụng
          </ConfirmSubmitButton>
          <Feedback state={deleteState} />
        </form>
      </div>
    </details>
  );
}
