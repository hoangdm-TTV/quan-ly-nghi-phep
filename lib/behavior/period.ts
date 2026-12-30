import { getDashboardDateFilterSelection } from "@/lib/dashboard/date-filter";
import type { DashboardDateFilterSelection, DashboardDateView } from "@/lib/dashboard/report-filter-options";
import { addDays } from "@/lib/date-time";
import { daysBetween } from "@/lib/reports/period";

/** Kiểu xem của trang: không có "Tất cả" vì mức đánh giá và so sánh kỳ trước cần một kỳ cụ thể. */
export type BehaviorDateView = Exclude<DashboardDateView, "all">;
export const BEHAVIOR_DATE_VIEWS: BehaviorDateView[] = ["day", "week", "month", "year", "range"];

export type BehaviorSelection = DashboardDateFilterSelection & { view: BehaviorDateView };
export type BehaviorDateParams = Partial<
  Record<"view" | "dayDate" | "weekDate" | "month" | "year" | "from" | "to", string>
>;

export type BehaviorRange = {
  fromDate: string;
  toDate: string;
  /** Kỳ trước để so sánh: kỳ đang dở thì chỉ lấy số ngày tương ứng cho công bằng. */
  previousFrom: string;
  previousTo: string;
};

/** App chưa có dữ liệu trước mốc này; chặn khoảng ngày quá dài do gõ nhầm năm. */
const EARLIEST_DATE = "2020-01-01";

/** Kỳ dài hơn số ngày này thì mức tính theo tháng có nhiều dấu hiệu nhất. */
const ONE_MONTH_DAYS = 31;

/** Mặc định tháng này. Kỳ chưa tới (hoặc quá xa) thì về kỳ hiện tại của cùng kiểu xem. */
export function parseBehaviorSelection(params: BehaviorDateParams, today: string): BehaviorSelection {
  const view = BEHAVIOR_DATE_VIEWS.find((value) => value === params.view) ?? "month";
  const selected = getDashboardDateFilterSelection({ ...params, view });
  const isUsable = selected.fromDate <= today && selected.toDate >= EARLIEST_DATE;
  return { ...(isUsable ? selected : getDashboardDateFilterSelection({ view })), view };
}

/** "2026-01" lùi 1 → "2025-12". */
export function shiftMonth(month: string, offset: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 7);
}

export function lastDayOfMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
}

/** Cùng ngày ở tháng khác; tháng đó ngắn hơn thì lấy ngày cuối tháng. */
function sameDayInMonth(date: string, month: string): string {
  const day = `${month}${date.slice(7)}`;
  const end = lastDayOfMonth(month);
  return day < end ? day : end;
}

export function behaviorRange({ view, ...selection }: BehaviorSelection, today: string): BehaviorRange {
  const fromDate = selection.fromDate < EARLIEST_DATE ? EARLIEST_DATE : selection.fromDate;
  const isFinished = selection.toDate <= today;
  const toDate = isFinished ? selection.toDate : today;
  if (view === "month" || view === "year") {
    const offset = view === "month" ? -1 : -12;
    const previousEndMonth = shiftMonth(toDate.slice(0, 7), offset);
    return {
      fromDate,
      toDate,
      previousFrom: `${shiftMonth(fromDate.slice(0, 7), offset)}-01`,
      previousTo: isFinished ? lastDayOfMonth(previousEndMonth) : sameDayInMonth(toDate, previousEndMonth),
    };
  }
  // Tuần đang dở so với cùng các thứ của tuần trước; ngày và khoảng ngày so với khoảng liền trước.
  const length = daysBetween(fromDate, toDate);
  const previousFrom = addDays(fromDate, view === "week" ? -7 : -(length + 1));
  return { fromDate, toDate, previousFrom, previousTo: addDays(previousFrom, length) };
}

/** true: đếm dấu hiệu chung cả kỳ; false: đếm riêng từng tháng rồi lấy tháng nhiều nhất. */
export function countsAsOneMonth({ fromDate, toDate }: Pick<BehaviorRange, "fromDate" | "toDate">): boolean {
  return daysBetween(fromDate, toDate) < ONE_MONTH_DAYS;
}
