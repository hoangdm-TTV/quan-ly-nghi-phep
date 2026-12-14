import Link from "next/link";
import { CalendarDays, CheckCircle2, Hourglass } from "lucide-react";
import { formatIsoDateRangeVN } from "@/lib/date-time";
import { formatLeavePeriod } from "@/lib/leave/day-part";
import type { MonthlyLeaveSummary } from "@/lib/leave/monthly-history";

const WEEKDAYS = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

function formatDays(value: number): string {
  return value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

function formatMonth(month: string): string {
  const [year, m] = month.split("-");
  return `${m}/${year}`;
}

function weekdayOf(isoDate: string): string {
  return WEEKDAYS[new Date(`${isoDate}T00:00:00.000Z`).getUTCDay()];
}

/** Khối "Đã nghỉ trong tháng" giúp người duyệt (GĐ) biết nhân viên đã nghỉ những ngày nào. */
export default function MonthlyLeaveHistory({
  summaries,
}: {
  summaries: MonthlyLeaveSummary[] | undefined;
}) {
  if (!summaries || summaries.length === 0) return null;

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-sky-300 bg-sky-50/60 p-4 text-xs sm:text-sm">
      {summaries.map((summary) => (
        <div key={summary.month} className="space-y-1.5">
          <p className="flex flex-wrap items-center gap-x-1.5 font-bold text-sky-900">
            <CalendarDays className="h-4 w-4 shrink-0 text-sky-600" />
            <span className="uppercase tracking-wide">
              Đã nghỉ trong tháng {formatMonth(summary.month)}:
            </span>
            <span>
              {summary.entries.length === 0
                ? "chưa nghỉ ngày nào"
                : `${formatDays(summary.takenDays)} ngày`}
            </span>
            <span className="font-medium text-sky-700">(chưa tính đơn này)</span>
          </p>

          {summary.entries.length > 0 && (
            <ul className="space-y-1.5 pl-1 sm:space-y-1">
              {summary.entries.map((entry) => (
                <li
                  key={entry.requestId}
                  className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2"
                >
                  <Link
                    href={`/leave/${entry.requestId}`}
                    className="font-semibold text-slate-900 underline-offset-2 hover:underline"
                  >
                    • {formatIsoDateRangeVN(entry.startDate, entry.endDate)}
                    {entry.startDate === entry.endDate &&
                      ` (${weekdayOf(entry.startDate)})`}
                  </Link>
                  <span className="pl-3 text-slate-600 sm:pl-0">
                    {formatLeavePeriod(
                      entry.startDate,
                      entry.endDate,
                      entry.startPeriod,
                      entry.endPeriod,
                    )}{" "}
                    · {formatDays(entry.durationDays)} ngày
                  </span>
                  <span
                    className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ml-3 sm:ml-0 ${
                      entry.approved
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {entry.approved ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <Hourglass className="h-3 w-3" />
                    )}
                    {entry.approved ? "Đã duyệt" : "Đang chờ duyệt"}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <p className="font-semibold text-sky-900">
            → Nếu duyệt đơn này: tổng {formatDays(summary.totalIfApproved)} ngày
            trong tháng
          </p>
        </div>
      ))}
    </div>
  );
}
