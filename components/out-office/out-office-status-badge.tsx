import { OutOfficeRequestKind, OutOfficeStatus } from "@/lib/out-office/workflow";

interface OutOfficeStatusBadgeProps {
  status: OutOfficeStatus;
  requestKind?: OutOfficeRequestKind;
  /** Cho nhãn dài xuống dòng (thẻ trên điện thoại); mặc định giữ 1 dòng như trong bảng. */
  wrap?: boolean;
}

export default function OutOfficeStatusBadge({
  status,
  requestKind = "OUTING",
  wrap = false,
}: OutOfficeStatusBadgeProps) {
  const configs: Record<OutOfficeStatus, { label: string; className: string }> =
    {
      PENDING: {
        label: "Chờ duyệt",
        className: "bg-amber-500/10 text-amber-800 border-amber-500/20",
      },
      APPROVED: {
        label:
          requestKind === "EARLY_DEPARTURE"
            ? "Đã duyệt - Chờ Bảo vệ xác nhận rời công ty"
            : "Đã duyệt - Chờ xác nhận quy trình ra/về",
        className: "bg-blue-500/10 text-blue-800 border-blue-500/20",
      },
      RECORDED: {
        label: "Đã ghi nhận - Không cần duyệt",
        className: "bg-violet-500/10 text-violet-800 border-violet-500/20",
      },
      COMPLETED: {
        label: "Hoàn tất",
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
      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        wrap ? "items-start whitespace-normal text-left" : "items-center whitespace-nowrap"
      } ${current.className}`}
    >
      <span
        className={`w-1.5 h-1.5 shrink-0 rounded-full mr-1.5 bg-current opacity-70 ${wrap ? "mt-1.5" : ""}`}
      ></span>
      {current.label}
    </span>
  );
}
