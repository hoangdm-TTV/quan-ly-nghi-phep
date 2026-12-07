"use client";

import { useFormState } from "react-dom";
import {
  createTeamAction,
  deleteTeamAction,
  updateTeamAction,
} from "@/lib/admin/actions";
import type { HrDepartment, HrTeam } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

export function TeamForm({ departments }: { departments: HrDepartment[] }) {
  const [state, action] = useFormState(createTeamAction, {});
  return (
    <form action={action} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <input
        name="name"
        required
        minLength={2}
        maxLength={255}
        placeholder="Tên team"
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
      />
      <select
        name="departmentId"
        required
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
      >
        <option value="">Chọn phòng ban</option>
        {departments.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      <button className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">
        Thêm team
      </button>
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
  const [editState, editAction] = useFormState(updateTeamAction, {});
  const [deleteState, deleteAction] = useFormState(deleteTeamAction, {});
  return (
    <details className="border-b border-slate-100 last:border-0">
      <summary className="cursor-pointer py-2.5 text-sm font-medium text-slate-700">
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
            className="rounded border border-slate-300 px-2 py-1 text-xs"
          />
          <select
            name="departmentId"
            defaultValue={team.department_id || ""}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <button className="min-h-11 rounded bg-slate-800 px-3 py-2 text-sm text-white sm:min-h-0">
            Lưu team
          </button>
          <Feedback state={editState} />
        </form>
        <form action={deleteAction}>
          <input type="hidden" name="id" value={team.id} />
          <ConfirmSubmitButton
            className="min-h-11 rounded border border-rose-300 px-3 py-2 text-sm text-rose-700 sm:min-h-0"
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
