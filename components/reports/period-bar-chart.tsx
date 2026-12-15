import Link from "next/link";
import type { PeriodBucket } from "@/lib/reports/types";
import { formatNumber } from "./shared";

export type ChartSeries = {
  label: string;
  /** Class màu nền Tailwind, vd `bg-emerald-500`. */
  color: string;
  values: number[];
};

type Props = {
  periods: PeriodBucket[];
  series: ChartSeries[];
  hrefFor?: (period: PeriodBucket) => string;
  unit?: string;
};

/** Biểu đồ cột (cột chồng khi có nhiều series) theo từng kỳ; bấm cột để xem đơn. */
export default function PeriodBarChart({ periods, series, hrefFor, unit = "" }: Props) {
  const totals = periods.map((_, index) =>
    series.reduce((sum, item) => sum + (item.values[index] ?? 0), 0),
  );
  const max = Math.max(1, ...totals);
  const scrollable = periods.length > 12;

  if (totals.every((value) => value === 0)) {
    return <p className="py-12 text-center text-sm text-slate-400">Chưa có dữ liệu trong kỳ.</p>;
  }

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
            const total = totals[index];
            const title = `${period.label}: ${series
              .map((item) => `${item.label} ${formatNumber(item.values[index] ?? 0)}${unit}`)
              .join(", ")}`;
            const bar = (
              <>
                <span
                  className={`mb-1 text-xs font-bold tabular-nums sm:text-sm ${
                    total ? "text-slate-800" : "text-slate-300"
                  }`}
                >
                  {formatNumber(total)}
                </span>
                <div
                  className="flex w-4 flex-col-reverse overflow-hidden rounded-t sm:w-5"
                  style={{ height: `${(total / max) * 78}%`, minHeight: total ? "3px" : "0" }}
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
              </>
            );
            return (
              <div
                key={period.key}
                title={title}
                className={`flex min-w-0 flex-col items-center ${scrollable ? "w-14 shrink-0" : ""}`}
              >
                {hrefFor ? (
                  <Link
                    href={hrefFor(period)}
                    aria-label={`Xem đơn ${period.label}`}
                    className="flex h-36 w-full flex-col items-center justify-end rounded-t hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    {bar}
                  </Link>
                ) : (
                  <div className="flex h-36 w-full flex-col items-center justify-end">{bar}</div>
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
