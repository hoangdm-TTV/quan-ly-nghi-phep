"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLinkStatus } from "next/link";
import { LoaderCircle, type LucideIcon } from "lucide-react";

/** Trang mở nhanh hơn mức này thì không hiện gì, tránh nháy. */
const SHOW_AFTER_MS = 150;

/**
 * Icon của một mục menu, đặt bên trong <Link>. Trang đích mở chậm thì icon thành vòng
 * xoay và có vạch chạy ở mép trên màn hình (menu trái trên điện thoại đóng ngay khi bấm).
 * Dùng thay loading.tsx: Next 15.5 lỗi khi có loading.tsx, xem PERF-04 trong PROGRESS.md.
 */
export default function LinkPendingIcon({
  icon: Icon,
  className,
}: {
  icon: LucideIcon;
  className?: string;
}) {
  const { pending } = useLinkStatus();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setSlow(true), SHOW_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [pending]);

  if (!pending || !slow) return <Icon className={className} />;
  return (
    <>
      <LoaderCircle className={`${className ?? ""} animate-spin`} aria-hidden />
      {/* Portal: menu trái có transform nên `fixed` bên trong nó không bám màn hình. */}
      {createPortal(
        <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-1 animate-pulse bg-emerald-500">
          <span className="sr-only">Đang mở trang…</span>
        </div>,
        document.body,
      )}
    </>
  );
}
