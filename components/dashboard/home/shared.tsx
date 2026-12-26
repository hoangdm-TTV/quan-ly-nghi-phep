import StatusBadge from "@/components/shared/status-badge";
import type { StatusDisplay } from "@/lib/requests/status-display";
import type { AbsenceTrendGrouping } from "@/lib/dashboard/queries";
import type { getDashboardDateFilterSelection } from "@/lib/dashboard/date-filter";

/** Nhãn rút gọn cho danh sách hoạt động ở trang chủ. */
const ACTIVITY_STATUS: Record<string, StatusDisplay> = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  APPROVED_BY_LEAD: { label: "Chờ Giám đốc", tone: "info" },
  WAITING_FOR_DOC: { label: "Chờ nộp giấy", tone: "special" },
  APPROVED: { label: "Chờ xác nhận ra/về", tone: "success" },
  RECORDED: { label: "Đã ghi nhận (không cần duyệt)", tone: "special" },
  COMPLETED: { label: "Hoàn tất", tone: "success" },
  REJECTED: { label: "Từ chối", tone: "danger" },
  CANCELLED: { label: "Đã hủy", tone: "neutral" },
};

// Số 0 hiển thị nhạt để các số có giá trị nổi bật hơn
export function numberTone(value: number, tone = "text-slate-900") {
  return value === 0 ? "text-slate-600" : tone;
}

export function ActivityStatusBadge({ status }: { status: string }) {
  const display = ACTIVITY_STATUS[status] ?? { label: status, tone: "neutral" };
  return <StatusBadge {...display} className="whitespace-normal text-sm font-semibold" />;
}

export function SectionHeading({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between pb-2 border-b border-slate-200/90">
      <div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          {title}
        </h2>
        {detail && (
          <p className="text-sm sm:text-base text-slate-500">{detail}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export function getTrendGrouping(
  dateFilter: ReturnType<typeof getDashboardDateFilterSelection>,
): AbsenceTrendGrouping {
  if (dateFilter.view === "day" || dateFilter.view === "week") {
    return "day";
  }
  if (dateFilter.view === "month") return "week";
  if (dateFilter.view === "year") return "month";
  if (dateFilter.view === "all") return "year";

  const spanDays =
    (Date.parse(`${dateFilter.toDate}T00:00:00Z`) -
      Date.parse(`${dateFilter.fromDate}T00:00:00Z`)) /
    (24 * 60 * 60 * 1000);
  if (spanDays <= 31) return "day";
  if (spanDays <= 365) return "month";
  return "year";
}
