"use client";

import { useActionState } from "react";
import { Upload } from "lucide-react";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { uploadTimesheetAction } from "@/lib/timesheet/actions";
import ActionMessage from "./action-message";

const controlClassName =
  "min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand";

/** 12 tháng gần đây do trang (server) truyền vào, để giờ máy người dùng sai không ảnh hưởng. */
export default function TimesheetUploadForm({ months }: { months: Array<{ value: string; label: string }> }) {
  const [state, formAction] = useActionState(uploadTimesheetAction, null);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
        <div className="min-w-0">
          <label htmlFor="timesheet-month" className="mb-1.5 block text-xs font-bold text-slate-700">
            Tháng
          </label>
          <select id="timesheet-month" name="month" required className={controlClassName}>
            {months.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="timesheet-file" className="mb-1.5 block text-xs font-bold text-slate-700">
            File Excel (.xlsx, tối đa 5MB)
          </label>
          <input
            id="timesheet-file"
            name="file"
            type="file"
            required
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className={controlClassName}
          />
        </div>
        <PendingSubmitButton icon={Upload} pendingLabel="Đang đọc file...">
          Tải lên
        </PendingSubmitButton>
      </div>
      <ActionMessage state={state} />
    </form>
  );
}
