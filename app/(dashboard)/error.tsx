"use client";

import ErrorFallback from "@/components/shared/error-fallback";

// Lỗi trong một trang dashboard: giữ nguyên menu/header, chỉ thay phần nội dung.
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorFallback error={error} reset={reset} />;
}
