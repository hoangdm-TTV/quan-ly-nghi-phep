"use client";

import { useMemo } from "react";
import {
  getVietnamCurrentDate,
  getWeekDateRange,
} from "@/lib/dashboard/date-filter";

type Props = {
  id: string;
  name: string;
  /** Một ngày bất kỳ trong tuần (yyyy-mm-dd); giá trị gửi đi luôn là ngày Thứ 2. */
  value: string;
  onChange: (mondayDate: string) => void;
  className: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isValidIsoDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(toUtcDate(value).getTime())
  );
}

function addDays(isoDate: string, days: number): string {
  return toIso(new Date(toUtcDate(isoDate).getTime() + days * DAY_MS));
}

/** Năm ISO của tuần = năm chứa ngày Thứ 5 của tuần đó. */
function getIsoWeekYear(monday: string): number {
  return toUtcDate(addDays(monday, 3)).getUTCFullYear();
}

/** Ngày Thứ 2 của tuần 1 theo ISO (tuần chứa ngày 04/01). */
function getFirstIsoMonday(year: number): string {
  return getWeekDateRange(`${year}-01-04`).fromDate;
}

function formatDayMonth(isoDate: string): string {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;
}

function formatWeekOption(monday: string): string {
  return `${formatDayMonth(monday)} – ${formatDayMonth(addDays(monday, 6))}`;
}

function getSelectedMonday(value: string): string {
  const anchor = isValidIsoDate(value) ? value : getVietnamCurrentDate();
  return getWeekDateRange(anchor).fromDate;
}

/** Nhãn ô chọn tuần: "Tuần 50 · 2026" (số tuần và năm theo ISO). */
export function getWeekFieldLabel(value: string): string {
  const monday = getSelectedMonday(value);
  const weekYear = getIsoWeekYear(monday);
  const firstMonday = getFirstIsoMonday(weekYear);
  const weekNumber =
    Math.round(
      (toUtcDate(monday).getTime() - toUtcDate(firstMonday).getTime()) /
        (7 * DAY_MS),
    ) + 1;
  return `Tuần ${weekNumber} · ${weekYear}`;
}

const navButtonClassName =
  "inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-1.5 text-base font-bold text-slate-600 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500";

export default function WeekSelect({
  id,
  name,
  value,
  onChange,
  className,
}: Props) {
  const selectedMonday = getSelectedMonday(value);
  const weekYear = getIsoWeekYear(selectedMonday);

  const weeks = useMemo(() => {
    const firstMonday = getFirstIsoMonday(weekYear);
    const nextYearMonday = getFirstIsoMonday(weekYear + 1);
    const list: string[] = [];
    for (
      let monday = firstMonday;
      monday < nextYearMonday;
      monday = addDays(monday, 7)
    ) {
      list.push(monday);
    }
    return list;
  }, [weekYear]);

  return (
    <div className="flex min-w-0 gap-1">
      <button
        type="button"
        onClick={() => onChange(addDays(selectedMonday, -7))}
        className={navButtonClassName}
        aria-label="Tuần trước"
        title="Tuần trước"
      >
        ‹
      </button>
      <select
        id={id}
        name={name}
        value={selectedMonday}
        onChange={(event) => onChange(event.target.value)}
        className={`${className} min-w-0 flex-1`}
      >
        {weeks.map((monday) => (
          <option key={monday} value={monday}>
            {formatWeekOption(monday)}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => onChange(addDays(selectedMonday, 7))}
        className={navButtonClassName}
        aria-label="Tuần sau"
        title="Tuần sau"
      >
        ›
      </button>
    </div>
  );
}
