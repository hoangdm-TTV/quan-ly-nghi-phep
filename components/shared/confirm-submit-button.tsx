"use client";

import { useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import ConfirmDialog, { type ConfirmTone } from "@/components/shared/confirm-dialog";
import Button, { type ButtonSize, type ButtonVariant } from "@/components/ui/button";

/**
 * Nút nằm trong <form>: bấm thì hỏi lại bằng hộp xác nhận dùng chung, đồng ý
 * mới gửi form (thay cho onSubmit + window.confirm).
 */
export default function ConfirmSubmitButton({
  children,
  variant,
  size = "sm",
  className,
  title,
  message,
  confirmLabel,
  tone = "danger",
  pendingLabel = "Đang xử lý...",
}: {
  children: ReactNode;
  /** Kiểu nút mở hộp xác nhận; mặc định theo `tone`. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  tone?: ConfirmTone;
  pendingLabel?: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // Nút luôn nằm trong <form>: khóa lại và báo đang xử lý trong lúc form gửi đi.
  const { pending } = useFormStatus();

  return (
    <>
      <Button
        ref={buttonRef}
        variant={variant ?? tone}
        size={size}
        className={className}
        loading={pending}
        loadingLabel={pendingLabel}
        onClick={() => {
          // Kiểm tra các ô bắt buộc của form trước khi hỏi xác nhận.
          const form = buttonRef.current?.form;
          if (form && !form.reportValidity()) return;
          setOpen(true);
        }}
      >
        {children}
      </Button>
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
