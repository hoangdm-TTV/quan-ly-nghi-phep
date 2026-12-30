import Link from "next/link";
import type { ReactNode } from "react";
import type { PeriodBucket } from "@/lib/reports/types";
import { formatNumber } from "@/lib/date-time";
import EmptyState from "@/components/shared/empty-state";

export type ChartSeries = {
  label: string;
  /** Class màu nền Tailwind, vd `bg-emerald-500`. */
  color: string;
  /** Class màu chữ cho số trên cột (kiểu `grouped`), vd `text-emerald-700`. */
  textColor?: string;
  values: number[];
};

type Props = {
  periods: PeriodBucket[];
  series: ChartSeries[];
  hrefFor?: (period: PeriodBucket) => string;
  unit?: string;
  /** `stacked`: cột chồng, ghi tổng; `grouped`: các cột đứng cạnh nhau, ghi số từng loại. */
  layout?: "stacked" | "grouped";
  /** Nhiều kỳ hơn số này thì cuộn ngang thay vì ép cột hẹp lại. */
  scrollAfter?: number;
};

const BAR_AREA = 78; // % chiều cao dành cho cột, phần còn lại cho con số

/** Biểu đồ cột theo từng kỳ; bấm vào kỳ để xem đơn. */
export default function PeriodBarChart({
  periods,
  series,
  hrefFor,
  unit = "",
  layout = "stacked",
  scrollAfter,
}: Props) {
  const grouped = layout === "grouped" && series.length > 1;
  const totals = periods.map((_, index) =>
    series.reduce((sum, item) => sum + (item.values[index] ?? 0), 0),
  );
  const max = Math.max(
    1,
    ...(grouped ? series.flatMap((item) => item.values) : totals),
  );
  const scrollable = periods.length > (scrollAfter ?? (grouped ? 10 : 12));

  if (totals.every((value) => value === 0)) {
    return <EmptyState variant="inline" title="Chưa có dữ liệu trong kỳ." />;
  }

  const stackedBar = (index: number) => {
    const total = totals[index];
    return (
      <div className="flex h-full flex-col items-center justify-end">
        <span
          className={`mb-1 text-xs font-bold tabular-nums sm:text-sm ${
            total ? "text-slate-800" : "text-slate-300"
          }`}
        >
          {formatNumber(total)}
        </span>
        <div
          className="flex w-4 flex-col-reverse overflow-hidden rounded-t sm:w-5"
          style={{ height: `${(total / max) * BAR_AREA}%`, minHeight: total ? "3px" : "0" }}
        >
          {series.map((item) => {
            const value = item.values[index] ?? 0;
            return value ? (
              <div
                key={item.label}
                className={item.color}
                style={{ height: `${(value / total) * 100}%` }}
              />
            ) : null;
          })}
        </div>
      </div>
    );
  };

  const groupedBars = (index: number) => {
    if (!totals[index]) {
      return (
        <div className="flex h-full items-end justify-center">
          <span className="text-xs font-bold text-slate-300">0</span>
        </div>
      );
    }
    return (
      <div className="flex h-full items-end justify-center gap-0.5">
        {series.map((item) => {
          const value = item.values[index] ?? 0;
          return (
            <div key={item.label} className="flex h-full w-3.5 flex-col items-center justify-end">
              {value > 0 && (
                <span
                  className={`mb-0.5 text-[11px] font-bold tabular-nums sm:text-xs ${
                    item.textColor ?? "text-slate-800"
                  }`}
                >
                  {formatNumber(value)}
                </span>
              )}
              <div
                className={`w-2.5 rounded-t ${item.color}`}
                style={{ height: `${(value / max) * BAR_AREA}%`, minHeight: value ? "3px" : "0" }}
              />
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div>
      {series.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-4 text-[13px] font-medium text-slate-600">
          {series.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${item.color}`} />
              {item.label}
            </span>
          ))}
        </div>
      )}
      {/* rtl: khi cuộn ngang, khung mở sẵn ở kỳ mới nhất */}
      <div className="overflow-x-auto pb-2" dir={scrollable ? "rtl" : "ltr"}>
        <div
          dir="ltr"
          className={`items-end gap-2 border-b border-l border-slate-200 px-2 pb-2 ${
            scrollable ? "flex min-w-max" : "grid w-full"
          }`}
          style={
            scrollable
              ? undefined
              : { gridTemplateColumns: `repeat(${periods.length}, minmax(0, 1fr))` }
          }
        >
          {periods.map((period, index) => {
            const title = `${period.label}: ${series
              .map((item) => `${item.label} ${formatNumber(item.values[index] ?? 0)}${unit}`)
              .join(", ")}`;
            const content: ReactNode = grouped ? groupedBars(index) : stackedBar(index);
            return (
              <div
                key={period.key}
                title={title}
                className={`flex min-w-0 flex-col items-center ${
                  scrollable ? (grouped ? "w-16 shrink-0" : "w-14 shrink-0") : ""
                }`}
              >
                {hrefFor ? (
                  <Link
                    href={hrefFor(period)}
                    aria-label={`Xem đơn ${period.label}`}
                    className="block h-36 w-full rounded-t hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    {content}
                  </Link>
                ) : (
                  <div className="h-36 w-full">{content}</div>
                )}
                <span className="mt-2 whitespace-nowrap text-[11px] text-slate-500 sm:text-xs">
                  {period.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
