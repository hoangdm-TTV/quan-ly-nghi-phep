"use client";

import { useId, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Modal from "@/components/shared/modal";
import Button from "@/components/ui/button";

export type ConfirmTone = "danger" | "primary";

const TONES: Record<ConfirmTone, { icon: string; Icon: typeof AlertTriangle }> = {
  danger: {
    icon: "bg-rose-50 text-rose-600",
    Icon: AlertTriangle,
  },
  primary: {
    icon: "bg-emerald-50 text-brand",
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
  const titleId = useId();
  const { icon, Icon } = TONES[tone];
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!pending) onCancel();
      }}
      size="sm"
      labelledBy={titleId}
      panelClassName="whitespace-normal text-left"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone}
            onClick={onConfirm}
            loading={pending}
            loadingLabel="Đang xử lý..."
            autoFocus
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${icon}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <h2 id={titleId} className="text-base font-bold text-slate-900">{title}</h2>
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
