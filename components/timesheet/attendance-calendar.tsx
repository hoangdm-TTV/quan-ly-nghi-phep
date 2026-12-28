import type { DayCells } from "@/lib/timesheet/types";
import TimesheetCalendar from "./timesheet-calendar";

/** Giờ chấm công từng ngày của một người, dùng một mình hoặc đặt dưới số công để đối chiếu. */
export default function AttendanceCalendar({ month, days }: { month: string; days: DayCells[] }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-2.5 pt-4 shadow-xs sm:p-6">
      <h2 className="mb-3 px-1 text-base font-bold text-slate-900">Giờ chấm công từng ngày</h2>
      <TimesheetCalendar month={month} days={days} />
    </section>
  );
}
