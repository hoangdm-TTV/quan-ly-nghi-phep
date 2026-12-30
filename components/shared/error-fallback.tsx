"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";

type ErrorFallbackProps = {
  error: Error & { digest?: string };
  reset: () => void;
  /** Có hiện nút về trang chủ hay không (trang đăng nhập/in thì ẩn). */
  showHomeLink?: boolean;
};

const CHUNK_RELOAD_KEY = "chunk-error-reloaded-at";

/** Tab còn giữ bản cũ sau khi deploy: thiếu file JS/CSS, hoặc máy chủ không còn Server Action đó. */
export function isChunkLoadError(error: Error) {
  return (
    error.name === "ChunkLoadError" ||
    /Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed|Server Action .+ was not found on the server/i.test(
      error.message,
    )
  );
}

/**
 * Bấm gửi nhưng không tới được máy chủ: mất mạng ("Load failed" là của Safari), hoặc
 * proxy/tunnel trả trang lỗi của nó thay cho app.
 */
export function isConnectionError(error: unknown) {
  if (!(error instanceof Error)) return false;
  return (
    (error.name === "TypeError" && /^(Load failed|Failed to fetch|NetworkError\b)/i.test(error.message)) ||
    /An unexpected response was received from the server/i.test(error.message)
  );
}

/**
 * Tự tải lại trang 1 lần khi gặp lỗi chunk (chặn lặp vô hạn bằng sessionStorage,
 * cho phép tải lại tiếp sau 30 giây). Trả về true nếu đã gọi reload.
 */
export function reloadOnceForChunkError(error: Error) {
  if (!isChunkLoadError(error)) return false;
  try {
    const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - last < 30_000) return false;
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // Safari chế độ riêng tư có thể chặn sessionStorage: vẫn tải lại 1 lần.
  }
  window.location.reload();
  return true;
}

export default function ErrorFallback({ error, reset, showHomeLink = true }: ErrorFallbackProps) {
  useEffect(() => {
    console.error("[ErrorBoundary]", error);
    reloadOnceForChunkError(error);
  }, [error]);

  const chunkError = isChunkLoadError(error);
  const connectionError = !chunkError && isConnectionError(error);

  return (
    <div role="alert" className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <AlertTriangle className="h-6 w-6" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-bold text-slate-900">
        {chunkError
          ? "Ứng dụng vừa được cập nhật"
          : connectionError
            ? "Không kết nối được máy chủ"
            : "Đã có lỗi khi hiển thị trang"}
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        {chunkError
          ? "Vui lòng tải lại trang để dùng phiên bản mới nhất."
          : connectionError
            ? "Thao tác vừa rồi có thể chưa được lưu. Hãy kiểm tra mạng, bấm Thử lại và xem lại trước khi gửi lần nữa."
            : "Dữ liệu của bạn không bị mất. Hãy thử lại; nếu vẫn lỗi, tải lại trang hoặc báo bộ phận IT."}
      </p>
      {error.digest ? <p className="mt-2 text-xs text-slate-400">Mã lỗi: {error.digest}</p> : null}
      <div className="mt-6 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
        <button
          type="button"
          onClick={() => (chunkError ? window.location.reload() : reset())}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-[#004a31]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
          {chunkError ? "Tải lại trang" : "Thử lại"}
        </button>
        {showHomeLink ? (
          // Dùng <a> thay <Link> để tải lại hẳn trang, bỏ trạng thái client đang lỗi.
          // eslint-disable-next-line @next/next/no-html-link-for-pages -- cố ý tải lại toàn trang
          <a
            href="/"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Home className="h-4 w-4" aria-hidden />
            Về trang chủ
          </a>
        ) : null}
      </div>
    </div>
  );
}
