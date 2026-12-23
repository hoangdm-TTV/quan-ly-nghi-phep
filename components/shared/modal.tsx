"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { twMerge } from "tailwind-merge";

type ModalSize = "sm" | "md" | "lg";

const sizeClassNames: Record<ModalSize, string> = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-xl",
};

type ModalProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Tiêu đề mặc định (kèm nút đóng). Bỏ qua nếu truyền `header`. */
  title?: ReactNode;
  /** Header tự dựng, nằm ngoài vùng cuộn. Khi dùng, truyền `labelledBy` trỏ tới id tiêu đề. */
  header?: ReactNode;
  footer?: ReactNode;
  size?: ModalSize;
  closeOnBackdrop?: boolean;
  labelledBy?: string;
  overlayClassName?: string;
  panelClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
};

export default function Modal({
  open,
  onClose,
  children,
  title,
  header,
  footer,
  size = "md",
  closeOnBackdrop = true,
  labelledBy,
  overlayClassName,
  panelClassName,
  bodyClassName,
  footerClassName,
}: ModalProps) {
  const generatedTitleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!open) return null;

  const showDefaultHeader = !header && title !== undefined;
  const titleId = labelledBy ?? (showDefaultHeader ? generatedTitleId : undefined);

  const dialog = (
    <div
      className={twMerge(
        "fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4",
        overlayClassName,
      )}
      // Modal có thể nằm trong hàng bảng bấm được: chặn click lan lên phần tử cha.
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={twMerge(
          "flex max-h-[calc(var(--app-vh)-2rem)] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-xl focus:outline-none",
          sizeClassNames[size],
          panelClassName,
        )}
      >
        {header}
        {showDefaultHeader && (
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 id={titleId} className="min-w-0 text-base font-bold text-slate-900">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 sm:h-9 sm:w-9"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div
          className={twMerge(
            "min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6",
            bodyClassName,
          )}
        >
          {children}
        </div>

        {footer && (
          <div
            className={twMerge(
              "border-t border-slate-100 px-5 py-4 sm:px-6",
              footerClassName,
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  // Render ra body để không bị các lớp xếp chồng của phần tử cha (vd: cột
  // Thao tác dính trong bảng) che mất. Sự kiện React vẫn đi theo cây component.
  return typeof document === "undefined"
    ? dialog
    : createPortal(dialog, document.body);
}
