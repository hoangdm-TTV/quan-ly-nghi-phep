"use client";

import { useEffect } from "react";
import { reloadOnceForChunkError } from "@/components/shared/error-fallback";

// Lớp cuối cùng: lỗi ngay trong root layout. Thay toàn bộ <html>, nên không dựa vào
// globals.css/Tailwind — dùng style inline để luôn hiển thị được.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[GlobalError]", error);
    reloadOnceForChunkError(error);
  }, [error]);

  const button: React.CSSProperties = {
    minHeight: 44,
    padding: "0 16px",
    borderRadius: 12,
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
    border: "1px solid #005a3c",
  };

  return (
    <html lang="vi">
      <body style={{ margin: 0, fontFamily: "-apple-system, 'Segoe UI', Roboto, Arial, sans-serif", background: "#f6f7f5", color: "#0f172a" }}>
        <div role="alert" style={{ maxWidth: 420, margin: "0 auto", padding: "64px 16px", textAlign: "center" }}>
          <h1 style={{ fontSize: 20, margin: 0 }}>Đã có lỗi khi tải ứng dụng</h1>
          <p style={{ fontSize: 15, color: "#475569", lineHeight: 1.5 }}>
            Vui lòng thử lại hoặc tải lại trang. Nếu vẫn lỗi, hãy báo bộ phận IT.
          </p>
          {error.digest ? <p style={{ fontSize: 12, color: "#94a3b8" }}>Mã lỗi: {error.digest}</p> : null}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 24 }}>
            <button type="button" onClick={() => reset()} style={{ ...button, background: "#005a3c", color: "#fff" }}>
              Thử lại
            </button>
            <button type="button" onClick={() => window.location.reload()} style={{ ...button, background: "#fff", color: "#005a3c" }}>
              Tải lại trang
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
