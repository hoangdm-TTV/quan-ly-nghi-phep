"use client";

import { useActionState } from "react";
import {
  createDepartmentAction,
  deleteDepartmentAction,
  updateDepartmentAction,
} from "@/lib/admin/actions";
import type { HrDepartment } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

export function DepartmentForm() {
  const [state, action] = useActionState(createDepartmentAction, {});
  return (
    <form action={action} className="flex flex-wrap gap-2">
      <input
        name="name"
        required
        minLength={2}
        maxLength={255}
        placeholder="Tên phòng ban"
        className="min-h-11 mouse:min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
      />
      <PendingSubmitButton
        pendingLabel="Đang thêm..."
        className="rounded-lg"
      >
        Thêm
      </PendingSubmitButton>
      <div className="basis-full empty:hidden">
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function DepartmentRow({ department }: { department: HrDepartment }) {
  const [editState, editAction] = useActionState(updateDepartmentAction, {});
  const [deleteState, deleteAction] = useActionState(deleteDepartmentAction, {});
  return (
    <details className="border-b border-slate-100 last:border-0">
      <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-medium text-slate-700 mouse:min-h-0">
        {department.name}
      </summary>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <form action={editAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={department.id} />
          <input
            name="name"
            defaultValue={department.name}
            className="min-h-11 mouse:min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <PendingSubmitButton variant="secondary" className="rounded-lg">
            Đổi tên
          </PendingSubmitButton>
          <div className="basis-full empty:hidden">
            <Feedback state={editState} />
          </div>
        </form>
        <form action={deleteAction}>
          <input type="hidden" name="id" value={department.id} />
          <ConfirmSubmitButton
            variant="secondary"
            className="w-full border-rose-300 text-rose-700 hover:bg-rose-50 sm:w-auto"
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
