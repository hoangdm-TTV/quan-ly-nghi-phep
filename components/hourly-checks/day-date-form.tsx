"use client";

import { useRouter } from "next/navigation";
import DateInput from "@/components/shared/date-input";

/** Chọn ngày để xem, đổi là mở ngay. */
export default function DayDateForm({ date, max }: { date: string; max: string }) {
  const router = useRouter();
  return (
    <div className="w-full sm:w-52">
      <label htmlFor="hourly-date" className="mb-1 block text-xs font-semibold text-slate-700">Ngày</label>
      <DateInput
        id="hourly-date"
        value={date}
        max={max}
        onChange={(value) => value && router.push(`/timesheet/hourly?date=${value}`)}
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm"
      />
    </div>
  );
}
