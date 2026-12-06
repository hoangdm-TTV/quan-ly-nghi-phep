"use client";

import { useFormState } from "react-dom";
import { setLeaveEntitlementAction } from "@/lib/admin/actions";
import type { HrLeaveEntitlement } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";

export default function EntitlementForm({
  year,
  employee,
}: {
  year: number;
  employee: HrLeaveEntitlement;
}) {
  const [state, action] = useFormState(setLeaveEntitlementAction, {});
  return (
    <form
      action={action}
      className="grid grid-cols-1 items-center gap-2 border-b border-slate-100 py-2 last:border-0 sm:grid-cols-[1fr_180px_140px_auto]"
    >
      <input type="hidden" name="userId" value={employee.user_id} />
      <input type="hidden" name="year" value={year} />
      <span className="text-xs font-medium text-slate-800">
        {employee.full_name}
        <span className="ml-2 text-slate-400">
          {employee.department_name || "Chưa phân bổ"} ·{" "}
          {employee.employee_code || "Chưa có mã"}
        </span>
      </span>
      <label className="text-[11px] text-slate-500">
        Hạn mức (ngày)
        <input
          type="number"
          name="days"
          min="0"
          max="366"
          step="0.5"
          required
          defaultValue={employee.entitled_days}
          className="ml-2 w-24 rounded border border-slate-300 px-2 py-1 text-sm text-slate-900"
        />
      </label>
      <button className="rounded-lg border border-emerald-300 px-3 py-2.5 text-sm font-bold text-emerald-800">
        Lưu
      </button>
      <Feedback state={state} />
    </form>
  );
}
