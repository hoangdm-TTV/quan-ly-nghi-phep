import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { twMerge } from "tailwind-merge";

type EmptyStateVariant = "card" | "box" | "inline";

const VARIANTS: Record<EmptyStateVariant, string> = {
  card: "space-y-3 rounded-2xl border border-slate-200 bg-white p-8 shadow-xs sm:p-12",
  box: "rounded-xl border border-dashed border-slate-200 px-4 py-6",
  inline: "px-4 py-8",
};

/**
 * Thông báo "Chưa có… / Không có…" khi danh sách rỗng.
 * - card: thay cho cả danh sách, đứng riêng trên trang (thường kèm icon + mô tả).
 * - box: khung viền đứt nằm trong một thẻ.
 * - inline: chỉ có chữ, đặt trong bảng, danh sách, biểu đồ hoặc khung thả xuống.
 */
export default function EmptyState({
  title,
  description,
  icon: Icon,
  action,
  variant = "card",
  tone = "neutral",
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  /** Nút gợi ý bước tiếp theo, vd "Tạo đơn đầu tiên". */
  action?: ReactNode;
  variant?: EmptyStateVariant;
  /** brand: rỗng là tin tốt (đã duyệt hết đơn). */
  tone?: "neutral" | "brand";
  className?: string;
}) {
  return (
    <div className={twMerge("text-center text-sm text-slate-500", VARIANTS[variant], className)}>
      {Icon && (
        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
            tone === "brand" ? "bg-emerald-50 text-brand" : "bg-slate-100 text-slate-400"
          }`}
        >
          <Icon className="h-6 w-6" aria-hidden />
        </div>
      )}
      {variant === "card" ? (
        <h2 className="text-base font-bold text-slate-800">{title}</h2>
      ) : (
        <p>{title}</p>
      )}
      {description && <p className="mx-auto max-w-sm">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
