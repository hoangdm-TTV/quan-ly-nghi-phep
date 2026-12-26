"use client";

import { useEffect, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import Button, { type ButtonProps } from "@/components/ui/button";

type PendingSubmitButtonProps = Omit<
  ButtonProps,
  "type" | "loading" | "loadingLabel"
> & {
  pendingLabel?: ReactNode;
  /** Việc phải chờ trước khi gửi được (vd: đang nén ảnh): cũng khoá nút và hiện vòng quay. */
  busy?: boolean;
  busyLabel?: ReactNode;
  /** Báo trạng thái đang gửi ra ngoài form (vd: để modal không đóng giữa chừng). */
  onPendingChange?: (pending: boolean) => void;
};

/**
 * Nút submit đặt trong <form action={...}>: tự khóa và hiện vòng quay khi form
 * đang gửi, tránh bấm lặp và cho người dùng biết hệ thống đang xử lý.
 */
export default function PendingSubmitButton({
  pendingLabel = "Đang lưu...",
  busy = false,
  busyLabel,
  onPendingChange,
  ...props
}: PendingSubmitButtonProps) {
  const { pending } = useFormStatus();
  useEffect(() => {
    onPendingChange?.(pending);
  }, [pending, onPendingChange]);

  return (
    <Button
      {...props}
      type="submit"
      loading={pending || busy}
      loadingLabel={pending ? pendingLabel : busyLabel}
    />
  );
}
