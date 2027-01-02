import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { twMerge } from "tailwind-merge";

/** Khung bấm vào tiêu đề để mở, có mũi tên. */
export default function Fold({
  title,
  isOpen = false,
  className,
  children,
}: {
  title: ReactNode;
  isOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details open={isOpen} className={twMerge("group overflow-hidden rounded-xl border border-slate-200 bg-white", className)}>
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-sm font-semibold text-slate-800">
        {title}
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 group-open:rotate-180" aria-hidden />
      </summary>
      {children}
    </details>
  );
}
