"use client";

import { X, CheckCircle2, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import Modal from "@/components/shared/modal";
import Button from "@/components/ui/button";

type ReviewItem = {
  label: string;
  value: ReactNode;
  emphasis?: boolean;
};

type RequestReviewModalProps = {
  open: boolean;
  title: string;
  description: string;
  items: ReviewItem[];
  onClose: () => void;
  onConfirm: () => void;
};

export default function RequestReviewModal({
  open,
  title,
  description,
  items,
  onClose,
  onConfirm,
}: RequestReviewModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      labelledBy="request-review-title"
      overlayClassName="bg-slate-950/55 backdrop-blur-[2px]"
      panelClassName="shadow-2xl ring-1 ring-slate-900/10"
      footerClassName="flex flex-col-reverse gap-2 bg-white sm:flex-row sm:justify-end"
      header={
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-brand">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="request-review-title"
                className="text-lg font-bold text-slate-900"
              >
                {title}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng popup xem lại"
            className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      }
      footer={
        <>
          <Button variant="secondary" icon={Pencil} onClick={onClose}>
            Quay lại chỉnh sửa
          </Button>
          <Button icon={CheckCircle2} onClick={onConfirm}>
            Xác nhận gửi đơn
          </Button>
        </>
      }
    >
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70">
        {items.map((item) => (
          <div
            key={item.label}
            className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[minmax(140px,0.38fr)_1fr] sm:gap-4"
          >
            <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {item.label}
            </dt>
            <dd
              className={`whitespace-pre-wrap break-words text-sm ${item.emphasis ? "font-bold text-brand" : "font-medium text-slate-900"}`}
            >
              {item.value || "—"}
            </dd>
          </div>
        ))}
      </div>
      <p className="mt-4 rounded-lg bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-900">
        Vui lòng kiểm tra kỹ các thông tin trên. Sau khi xác nhận, đơn sẽ
        được gửi đến người duyệt.
      </p>
    </Modal>
  );
}
