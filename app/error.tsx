"use client";

import ErrorFallback from "@/components/shared/error-fallback";

// Bắt lỗi của mọi trang dưới root layout (đăng nhập, trang in, layout dashboard).
export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorFallback error={error} reset={reset} />;
}
