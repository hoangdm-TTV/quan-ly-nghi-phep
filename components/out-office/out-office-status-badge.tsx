import { OutOfficeRequestKind, OutOfficeStatus } from "@/lib/out-office/workflow";

interface OutOfficeStatusBadgeProps {
  status: OutOfficeStatus;
  requestKind?: OutOfficeRequestKind;
}

export default function OutOfficeStatusBadge({
  status,
  requestKind = "OUTING",
}: OutOfficeStatusBadgeProps) {
  const configs: Record<OutOfficeStatus, { label: string; className: string }> =
    {
      PENDING: {
        label: "Chờ duyệt",
        className: "bg-amber-50 text-amber-700 border-amber-200",
      },
      APPROVED: {
        label:
          requestKind === "EARLY_DEPARTURE"
            ? "Đã duyệt - Chờ Bảo vệ xác nhận rời công ty"
            : "Đã duyệt - Chờ xác nhận quy trình ra/về",
        className: "bg-blue-50 text-blue-700 border-blue-200",
      },
      RECORDED: {
        label: "Đã ghi nhận - Không cần duyệt",
        className: "bg-violet-50 text-violet-700 border-violet-200",
      },
      COMPLETED: {
        label: "Hoàn tất",
        className: "bg-emerald-50 text-emerald-700 border-emerald-200",
      },
      REJECTED: {
        label: "Đã từ chối",
        className: "bg-rose-50 text-rose-700 border-rose-200",
      },
      CANCELLED: {
        label: "Đã hủy",
        className: "bg-slate-50 text-slate-700 border-slate-200",
      },
    };

  const current = configs[status] || {
    label: status,
    className: "bg-slate-50 text-slate-700 border-slate-200",
  };

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-medium border ${current.className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-70"></span>
      {current.label}
    </span>
  );
}
