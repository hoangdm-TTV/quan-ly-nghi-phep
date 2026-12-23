"use client";

import { useActionState } from "react";
import {
  createTeamAction,
  deleteTeamAction,
  updateTeamAction,
} from "@/lib/admin/actions";
import type { HrDepartment, HrTeam } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

export function TeamForm({ departments }: { departments: HrDepartment[] }) {
  const [state, action] = useActionState(createTeamAction, {});
  return (
    <form action={action} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <input
        name="name"
        required
        minLength={2}
        maxLength={255}
        placeholder="Tên team"
        className="min-h-10 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
      />
      <select
        name="departmentId"
        required
        className="min-h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
      >
        <option value="">Chọn phòng ban</option>
        {departments.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      <PendingSubmitButton
        pendingLabel="Đang thêm..."
        className="min-h-11 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white sm:min-h-10"
      >
        Thêm team
      </PendingSubmitButton>
      <div className="sm:col-span-3">
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function TeamRow({
  team,
  departments,
}: {
  team: HrTeam;
  departments: HrDepartment[];
}) {
  const [editState, editAction] = useActionState(updateTeamAction, {});
  const [deleteState, deleteAction] = useActionState(deleteTeamAction, {});
  return (
    <details className="border-b border-slate-100 last:border-0">
      <summary className="min-h-11 cursor-pointer break-words py-2.5 text-sm font-medium text-slate-700 sm:min-h-0">
        {team.name} ·{" "}
        {departments.find((d) => d.id === team.department_id)?.name ||
          "Chưa phân bổ"}
      </summary>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <form action={editAction} className="grid grid-cols-1 gap-2">
          <input type="hidden" name="id" value={team.id} />
          <input
            name="name"
            required
            defaultValue={team.name}
            className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            name="departmentId"
            defaultValue={team.department_id || ""}
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <PendingSubmitButton className="min-h-11 rounded-lg bg-slate-800 px-3 py-2 text-sm text-white sm:min-h-10">
            Lưu team
          </PendingSubmitButton>
          <Feedback state={editState} />
        </form>
        <form action={deleteAction}>
          <input type="hidden" name="id" value={team.id} />
          <ConfirmSubmitButton
            className="min-h-11 w-full rounded-lg border border-rose-300 px-3 py-2 text-sm text-rose-700 sm:min-h-10 sm:w-auto"
            title={`Xóa team "${team.name}"?`}
            message="Chỉ xóa được khi team chưa có nhân sự."
            confirmLabel="Xóa team"
          >
            Xóa nếu chưa có nhân sự
          </ConfirmSubmitButton>
          <Feedback state={deleteState} />
        </form>
      </div>
    </details>
  );
}
