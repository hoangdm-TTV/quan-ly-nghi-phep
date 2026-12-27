import type { TimesheetActionState } from "@/lib/timesheet/actions";

export default function ActionMessage({ state }: { state: TimesheetActionState | null }) {
  if (state?.error) {
    return (
      <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {state.error}
      </p>
    );
  }
  if (state?.success) {
    return (
      <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
        {state.success}
      </p>
    );
  }
  return null;
}
