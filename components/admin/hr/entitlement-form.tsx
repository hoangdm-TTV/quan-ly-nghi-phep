"use client";

import { useActionState } from "react";
import { setLeaveEntitlementAction } from "@/lib/admin/actions";
import type { HrLeaveEntitlement } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";
import PendingSubmitButton from "@/components/shared/pending-submit-button";

export default function EntitlementForm({
  year,
  employee,
}: {
  year: number;
  employee: HrLeaveEntitlement;
}) {
  const [state, action] = useActionState(setLeaveEntitlementAction, {});
  return (
    <form
      action={action}
      className="grid grid-cols-1 items-center gap-2 border-b border-slate-100 py-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-3"
    >
      <input type="hidden" name="userId" value={employee.user_id} />
      <input type="hidden" name="year" value={year} />
      <span className="min-w-0 break-words text-xs font-medium text-slate-800">
        {employee.full_name}
        <span className="ml-2 text-slate-400">
          {employee.department_name || "Chưa phân bổ"} ·{" "}
          {employee.employee_code || "Chưa có mã"}
        </span>
      </span>
      <label className="flex items-center gap-2 whitespace-nowrap text-[11px] text-slate-500">
        Hạn mức (ngày)
        <input
          type="number"
          name="days"
          min="0"
          max="366"
          step="0.5"
          required
          defaultValue={employee.entitled_days}
          className="min-h-10 w-24 rounded-lg border border-slate-300 px-2 py-2 text-sm text-slate-900"
        />
      </label>
      <PendingSubmitButton className="min-h-11 rounded-lg border border-emerald-300 px-4 py-2 text-sm font-bold text-emerald-800 sm:min-h-10">
        Lưu
      </PendingSubmitButton>
      <div className="sm:col-span-3 empty:hidden">
        <Feedback state={state} />
      </div>
    </form>
  );
}
