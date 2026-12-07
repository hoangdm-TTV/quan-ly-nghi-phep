"use client";

import { useRef, useState, type ReactNode } from "react";
import ConfirmDialog, { type ConfirmTone } from "@/components/shared/confirm-dialog";

/**
 * Nút nằm trong <form>: bấm thì hỏi lại bằng hộp xác nhận dùng chung, đồng ý
 * mới gửi form (thay cho onSubmit + window.confirm).
 */
export default function ConfirmSubmitButton({
  children,
  className,
  title,
  message,
  confirmLabel,
  tone = "danger",
  disabled,
}: {
  children: ReactNode;
  className?: string;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  tone?: ConfirmTone;
  disabled?: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        className={className}
        onClick={() => {
          // Kiểm tra các ô bắt buộc của form trước khi hỏi xác nhận.
          const form = buttonRef.current?.form;
          if (form && !form.reportValidity()) return;
          setOpen(true);
        }}
      >
        {children}
      </button>
      <ConfirmDialog
        open={open}
        title={title}
        message={message}
        confirmLabel={confirmLabel}
        tone={tone}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          buttonRef.current?.form?.requestSubmit();
        }}
      />
    </>
  );
}
