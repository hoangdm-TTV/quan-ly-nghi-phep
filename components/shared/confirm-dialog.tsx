"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Modal from "@/components/shared/modal";

export type ConfirmTone = "danger" | "primary";

const TONES: Record<ConfirmTone, { button: string; icon: string; Icon: typeof AlertTriangle }> = {
  danger: {
    button: "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500",
    icon: "bg-rose-50 text-rose-600",
    Icon: AlertTriangle,
  },
  primary: {
    button: "bg-[#005a3c] hover:bg-[#044e3f] focus-visible:ring-emerald-600",
    icon: "bg-emerald-50 text-[#005a3c]",
    Icon: CheckCircle2,
  },
};

/** Hộp xác nhận dùng chung thay cho window.confirm của trình duyệt. */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Xác nhận",
  cancelLabel = "Huỷ",
  tone = "danger",
  pending = false,
  error,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  pending?: boolean;
  error?: string;
  /** Nội dung thêm (vd: ô ghi chú) nằm dưới lời nhắn. */
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { button, icon, Icon } = TONES[tone];
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!pending) onCancel();
      }}
      size="sm"
      panelClassName="whitespace-normal text-left"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="min-h-11 rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 sm:min-h-0"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            autoFocus
            className={`min-h-11 rounded-lg px-4 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 sm:min-h-0 ${button}`}
          >
            {pending ? "Đang xử lý..." : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${icon}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          {message && <div className="text-sm text-slate-600">{message}</div>}
          {children}
          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700">
              {error}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
