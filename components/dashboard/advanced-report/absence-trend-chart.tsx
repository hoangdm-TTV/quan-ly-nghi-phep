import Link from "next/link";
import type {
  AbsenceTrendGrouping,
  AbsenceTrendItem,
} from "@/lib/dashboard/queries";
import { numberTone } from "@/components/dashboard/home/shared";
import EmptyState from "@/components/shared/empty-state";
import { buildReportLinks, type ReportFilter } from "./report-links";

/** Biểu đồ cột: số người có đơn theo từng ngày, tuần, tháng hoặc năm. */
export default function AbsenceTrendChart({
  trend,
  trendGrouping,
  filter,
}: {
  trend: AbsenceTrendItem[];
  trendGrouping: AbsenceTrendGrouping;
  filter: ReportFilter;
}) {
  const { statusFilters } = filter;
  const links = buildReportLinks(filter);
  const maxTrendEmployees = Math.max(
    1,
    ...trend.map((item) =>
      Math.max(item.leaveEmployees, item.outOfficeEmployees),
    ),
  );
  const isTrendScrollable = trend.length > 8;
  const groupingLabel = {
    day: "ngày",
    week: "tuần",
    month: "tháng",
    year: "năm",
  }[trendGrouping];

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 xl:col-span-7">
      <div className="mb-5">
        <div>
          <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
            Số nhân viên có đơn theo thời gian
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {statusFilters.leaveStatus === "ALL" &&
            statusFilters.outOfficeStatus === "ALL"
              ? "Số người có đơn đã duyệt trong kỳ"
              : "Số người có đơn theo trạng thái đã chọn"}{" "}
            · theo {groupingLabel}
          </p>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-4 text-[13px] font-medium text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
          Nghỉ phép
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
          Ra ngoài
        </span>
      </div>
      {trend.length === 0 ? (
        <EmptyState variant="inline" title="Chưa có dữ liệu trong kỳ." />
      ) : (
        <div
          className="overflow-x-auto pb-2"
          dir={isTrendScrollable ? "rtl" : "ltr"}
        >
          {/* rtl: khung cuộn mở sẵn ở kỳ mới nhất (bên phải); nội dung bên trong vẫn trái → phải */}
          <div
            dir="ltr"
            className={`items-end gap-3 border-b border-l border-slate-200 px-3 pb-2 ${
              isTrendScrollable
                ? "flex min-w-max"
                : "grid w-full"
            }`}
            style={
              isTrendScrollable
                ? undefined
                : {
                    gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))`,
                  }
            }
          >
            {trend.map((item) => (
              <div
                key={item.period}
                className={`flex min-w-0 flex-col items-center ${
                  isTrendScrollable
                    ? trendGrouping === "week"
                      ? "w-24 shrink-0"
                      : "w-16 shrink-0"
                    : ""
                }`}
                title={`${item.period}: nghỉ phép ${item.leaveEmployees} người, ${item.leaveRequests} đơn; ra ngoài ${item.outOfficeEmployees} người, ${item.outOfficeRequests} đơn`}
              >
                <div className="flex h-36 items-end gap-1">
                  <Link
                    href={links.leaves({
                      fromDate: item.fromDate,
                      toDate: item.toDate,
                    })}
                    aria-label={`Xem đơn nghỉ phép ${item.period}`}
                    className="flex h-full w-7 flex-col items-center justify-end rounded-t hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <span
                      className={`mb-1 text-sm font-bold tabular-nums ${numberTone(item.leaveEmployees, "text-emerald-700")}`}
                    >
                      {item.leaveEmployees}
                    </span>
                    <div
                      className="w-3 rounded-t bg-emerald-500"
                      style={{
                        height: `${(item.leaveEmployees / maxTrendEmployees) * 78}%`,
                        minHeight: item.leaveEmployees ? "3px" : "0",
                      }}
                    />
                  </Link>
                  <Link
                    href={links.outOffices({
                      fromDate: item.fromDate,
                      toDate: item.toDate,
                    })}
                    aria-label={`Xem đơn ra ngoài ${item.period}`}
                    className="flex h-full w-7 flex-col items-center justify-end rounded-t hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <span
                      className={`mb-1 text-sm font-bold tabular-nums ${numberTone(item.outOfficeEmployees, "text-blue-700")}`}
                    >
                      {item.outOfficeEmployees}
                    </span>
                    <div
                      className="w-3 rounded-t bg-blue-500"
                      style={{
                        height: `${(item.outOfficeEmployees / maxTrendEmployees) * 78}%`,
                        minHeight: item.outOfficeEmployees ? "3px" : "0",
                      }}
                    />
                  </Link>
                </div>
                <span className="mt-2 whitespace-nowrap text-xs text-slate-500">
                  {item.period}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
