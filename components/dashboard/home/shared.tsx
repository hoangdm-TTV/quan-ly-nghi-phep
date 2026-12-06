import type { AbsenceTrendGrouping } from "@/lib/dashboard/queries";
import type { getDashboardDateFilterSelection } from "@/lib/dashboard/date-filter";

const statusLabels: Record<string, { label: string; class: string }> = {
  PENDING: {
    label: "Chờ duyệt",
    class: "bg-amber-50 text-amber-800 border-amber-200",
  },
  APPROVED_BY_LEAD: {
    label: "Chờ Giám đốc",
    class: "bg-blue-50 text-blue-800 border-blue-200",
  },
  WAITING_FOR_DOC: {
    label: "Chờ nộp giấy",
    class: "bg-violet-50 text-violet-800 border-violet-200",
  },
  APPROVED: {
    label: "Chờ xác nhận ra/về",
    class: "bg-emerald-50 text-[#005a3c] border-emerald-200",
  },
  RECORDED: {
    label: "Đã ghi nhận (không cần duyệt)",
    class: "bg-violet-50 text-violet-800 border-violet-200",
  },
  COMPLETED: {
    label: "Hoàn tất",
    class: "bg-emerald-50 text-[#005a3c] border-emerald-200",
  },
  REJECTED: {
    label: "Từ chối",
    class: "bg-rose-50 text-rose-800 border-rose-200",
  },
  CANCELLED: {
    label: "Đã hủy",
    class: "bg-slate-50 text-slate-700 border-slate-200",
  },
};

// Số 0 hiển thị nhạt để các số có giá trị nổi bật hơn
export function numberTone(value: number, tone = "text-slate-900") {
  return value === 0 ? "text-slate-600" : tone;
}

export function StatusBadge({ status }: { status: string }) {
  const cfg = statusLabels[status] || {
    label: status,
    class: "bg-slate-50 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-semibold border ${cfg.class}`}
    >
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-70"></span>
      {cfg.label}
    </span>
  );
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
