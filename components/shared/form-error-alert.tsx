"use client";

import { useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";

/**
 * React 19 tự reset <form action={...}> sau mỗi lần gửi, kể cả khi máy chủ báo lỗi, làm mất
 * nội dung đang nhập. Gắn vào `ref` của form để giữ nguyên các ô. Phải là listener gốc: React
 * tắt sự kiện của mình trong lúc commit nên prop onReset không được gọi.
 */
export function keepFormValues(form: HTMLFormElement | null) {
  if (!form) return;
  const cancelReset = (event: Event) => event.preventDefault();
  form.addEventListener("reset", cancelReset);
  return () => form.removeEventListener("reset", cancelReset);
}

/** Lỗi máy chủ trả về cho form dài: tự cuộn tới và focus vì nút gửi nằm cuối trang. */
export default function FormErrorAlert({ state }: { state: { error?: string } }) {
  const ref = useRef<HTMLDivElement>(null);

  // Theo `state` chứ không theo chuỗi lỗi: gửi lại gặp đúng lỗi cũ vẫn phải cuộn lên.
  useEffect(() => {
    if (!state.error) return;
    ref.current?.scrollIntoView({ block: "center" });
    ref.current?.focus({ preventScroll: true });
  }, [state]);

  if (!state.error) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="flex items-center rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-400"
    >
      <AlertCircle className="mr-2 h-4 w-4 shrink-0" aria-hidden />
      <span>{state.error}</span>
    </div>
  );
}
