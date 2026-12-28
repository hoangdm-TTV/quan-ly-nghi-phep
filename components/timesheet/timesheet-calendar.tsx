import { isClockTime } from "@/lib/timesheet/cells";
import { weekdayOf } from "@/lib/timesheet/month";
import type { DayCells } from "@/lib/timesheet/types";
import { SHIFT_NAMES, shortLabel, valueClass } from "./day-label";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function DayCell({ day, cells, isSunday }: { day: number; cells: DayCells; isSunday: boolean }) {
  const entries = cells.flatMap((value, shift) => (value ? [{ value, shift }] : []));
  return (
    <li
      className={`flex min-h-[4.5rem] min-w-0 flex-col items-center gap-0.5 rounded-lg border px-0.5 py-1.5 sm:min-h-20 ${
        isSunday ? "border-rose-100 bg-rose-50/50" : "border-slate-200 bg-white"
      }`}
    >
      <span className={`text-[11px] font-medium ${isSunday ? "text-rose-700" : "text-slate-500"}`}>
        <span className="sr-only">Ngày </span>
        {day}
      </span>
      {entries.map(({ value, shift }) => (
        <span
          key={shift}
          title={`${SHIFT_NAMES[shift]}: ${value}`}
          className={`max-w-full text-center leading-tight ${valueClass(value)} ${
            // Giờ chấm "06:50" phải nằm gọn một dòng trong ô hẹp của điện thoại.
            isClockTime(value) ? "whitespace-nowrap tracking-tight" : "break-words"
          } ${shift === 0 ? "text-[11px] font-bold min-[400px]:text-xs sm:text-sm" : "text-[11px] font-medium sm:text-xs"}`}
        >
          <span className="sr-only">{SHIFT_NAMES[shift]}: </span>
          {shortLabel(value, shift)}
        </span>
      ))}
    </li>
  );
}

/** Lịch công của một người trong tháng, tuần bắt đầu từ Thứ 2. */
export default function TimesheetCalendar({ month, days }: { month: string; days: DayCells[] }) {
  const leadingBlanks = (weekdayOf(month, 1) + 6) % 7;
  return (
    <div>
      <div aria-hidden className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-500 sm:gap-1.5">
        {WEEKDAYS.map((label) => (
          <span key={label} className={label === "CN" ? "text-rose-700" : undefined}>
            {label}
          </span>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {leadingBlanks > 0 && (
          <li aria-hidden style={{ gridColumn: `span ${leadingBlanks} / span ${leadingBlanks}` }} />
        )}
        {days.map((cells, index) => (
          <DayCell
            key={index}
            day={index + 1}
            cells={cells}
            isSunday={weekdayOf(month, index + 1) === 0}
          />
        ))}
      </ol>
      <p className="mt-3 text-xs leading-5 text-slate-500">
        Số là giờ công, dấu + là tăng ca, Đ là ca đêm. P: nghỉ phép · KP: nghỉ không phép ·
        1/2: nửa ngày · NL: nghỉ lễ · TS: thai sản.
      </p>
    </div>
  );
}
