import type { ComponentPropsWithRef, ReactNode } from "react";
import { Loader2, type LucideIcon } from "lucide-react";
import { twMerge } from "tailwind-merge";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-1.5 border font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-brand text-white hover:bg-brand-dark focus-visible:ring-brand",
  secondary:
    "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:ring-slate-400",
  danger:
    "border-transparent bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500",
  ghost:
    "border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-slate-400",
};

// Trên điện thoại mọi cỡ đều cao ≥ 44px cho dễ chạm.
const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-11 rounded-lg px-3 py-2 text-xs mouse:min-h-0",
  md: "min-h-11 rounded-xl px-4 py-2 text-sm mouse:min-h-10",
  lg: "min-h-[52px] rounded-2xl px-4 py-3.5 text-base mouse:min-h-0 sm:rounded-xl sm:py-3 sm:text-sm",
};

const ICON_SIZES: Record<ButtonSize, string> = {
  sm: "h-3.5 w-3.5",
  md: "h-4 w-4",
  lg: "h-4 w-4",
};

type ButtonStyle = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
};

/** Class của Button, dùng cho thẻ <Link> cần trông giống nút. */
export function buttonClassName({
  variant = "primary",
  size = "md",
  className,
}: ButtonStyle = {}) {
  return twMerge(BASE, VARIANTS[variant], SIZES[size], className);
}

export type ButtonProps = ComponentPropsWithRef<"button"> &
  ButtonStyle & {
    icon?: LucideIcon;
    /** Đang xử lý: khoá nút, thay icon bằng vòng quay. */
    loading?: boolean;
    /** Chữ hiện khi đang xử lý; bỏ trống thì giữ nguyên nhãn. */
    loadingLabel?: ReactNode;
  };

export default function Button({
  variant,
  size = "md",
  className,
  icon: Icon,
  loading = false,
  loadingLabel,
  disabled,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  const iconClassName = `shrink-0 ${ICON_SIZES[size]}`;
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClassName({ variant, size, className })}
    >
      {loading ? (
        <Loader2 className={`${iconClassName} animate-spin`} aria-hidden />
      ) : (
        Icon && <Icon className={iconClassName} aria-hidden />
      )}
      {loading ? (loadingLabel ?? children) : children}
    </button>
  );
}
