import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";
import type { StatusTone } from "@/lib/requests/status-display";

const TONES: Record<StatusTone, string> = {
  warning: "border-amber-500/20 bg-amber-500/10 text-amber-800",
  info: "border-blue-500/20 bg-blue-500/10 text-blue-800",
  special: "border-violet-500/20 bg-violet-500/10 text-violet-800",
  success: "border-emerald-500/20 bg-emerald-500/10 text-brand",
  danger: "border-rose-500/20 bg-rose-500/10 text-rose-800",
  neutral: "border-slate-500/20 bg-slate-500/10 text-slate-700",
};

/**
 * Nhãn trạng thái dùng chung. Chữ và màu theo trạng thái đơn lấy từ
 * `lib/requests/status-display.ts`: `<StatusBadge {...leaveStatusDisplay(status)} />`.
 */
export default function StatusBadge({
  label,
  tone,
  wrap = false,
  className,
}: {
  label: ReactNode;
  tone: StatusTone;
  /** Cho nhãn dài xuống dòng (thẻ trên điện thoại); mặc định giữ 1 dòng như trong bảng. */
  wrap?: boolean;
  className?: string;
}) {
  return (
    <span
      className={twMerge(
        "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium",
        wrap ? "items-start whitespace-normal text-left" : "items-center whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      <span
        aria-hidden
        className={`mr-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70 ${wrap ? "mt-1.5" : ""}`}
      />
      {label}
    </span>
  );
}
