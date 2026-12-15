import { LeaveStatus } from "@/lib/leave/workflow";

interface LeaveStatusBadgeProps {
  status: LeaveStatus;
}

export default function LeaveStatusBadge({ status }: LeaveStatusBadgeProps) {
  const configs: Record<LeaveStatus, { label: string; className: string }> = {
    PENDING: {
      label: "Chờ duyệt",
      className: "bg-amber-500/10 text-amber-800 border-amber-500/20",
    },
    APPROVED_BY_LEAD: {
      label: "Chờ Giám đốc duyệt",
      className: "bg-blue-500/10 text-blue-800 border-blue-500/20",
    },
    WAITING_FOR_DOC: {
      label: "Chờ nộp giấy đã ký",
      className: "bg-violet-500/10 text-violet-800 border-violet-500/20",
    },
    COMPLETED: {
      label: "Đã hoàn tất",
      className: "bg-emerald-500/10 text-[#005a3c] border-emerald-500/20",
    },
    REJECTED: {
      label: "Đã từ chối",
      className: "bg-rose-500/10 text-rose-800 border-rose-500/20",
    },
    CANCELLED: {
      label: "Đã hủy",
      className: "bg-slate-500/10 text-slate-700 border-slate-500/20",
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
