import type { PeriodBucket, ReportGrouping } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  return toIso(new Date(toDate(iso).getTime() + days * DAY_MS));
}

function ddmm(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export function daysBetween(fromDate: string, toDate_: string): number {
  return Math.round((toDate(toDate_).getTime() - toDate(fromDate).getTime()) / DAY_MS);
}

/** Ngày đầu kỳ chứa `date` (thứ Hai với tuần, ngày 1 với tháng). */
export function bucketKeyOf(date: string, grouping: ReportGrouping): string {
  if (grouping === "day") return date;
  if (grouping === "month") return `${date.slice(0, 7)}-01`;
  const offset = (toDate(date).getUTCDay() + 6) % 7;
  return addDays(date, -offset);
}

function bucketEnd(start: string, grouping: ReportGrouping): string {
  if (grouping === "day") return start;
  if (grouping === "week") return addDays(start, 6);
  const [year, month] = start.split("-").map(Number);
  return toIso(new Date(Date.UTC(year, month, 0)));
}

/** Danh sách kỳ trong khoảng [fromDate, toDate], kỳ đầu/cuối được cắt theo khoảng. */
export function buildPeriodBuckets(
  fromDate: string,
  toDate_: string,
  grouping: ReportGrouping,
): PeriodBucket[] {
  const buckets: PeriodBucket[] = [];
  let key = bucketKeyOf(fromDate, grouping);
  while (key <= toDate_) {
    const end = bucketEnd(key, grouping);
    const from = key < fromDate ? fromDate : key;
    const to = end > toDate_ ? toDate_ : end;
    const label =
      grouping === "day"
        ? ddmm(from)
        : grouping === "month"
          ? `${key.slice(5, 7)}/${key.slice(0, 4)}`
          : from.slice(5, 7) === to.slice(5, 7)
            ? `${from.slice(8, 10)}-${ddmm(to)}`
            : `${ddmm(from)}-${ddmm(to)}`;
    buckets.push({ key, label, fromDate: from, toDate: to });
    key = addDays(end, 1);
  }
  return buckets;
}

export function formatShortDate(iso: string): string {
  return ddmm(iso);
}
