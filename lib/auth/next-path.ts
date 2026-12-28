/** Header nội bộ do middleware.ts ghi: trang đang mở, để đăng nhập xong quay lại đúng chỗ. */
export const REQUEST_PATH_HEADER = "x-app-path";

const BASE = "http://internal.invalid";

/** Chỉ nhận đường dẫn trong ứng dụng; mọi giá trị khác về "/" (chống chuyển hướng ra ngoài). */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string" || value.length > 1000) return "/";
  if (!value.startsWith("/") || /[\\\u0000-\u001f]/.test(value)) return "/";
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return "/";
  }
  if (url.origin !== BASE || url.pathname.startsWith("//")) return "/";
  if (/^\/(login|api)(\/|$)/.test(url.pathname)) return "/";
  return `${url.pathname}${url.search}`;
}

export function loginUrlFor(path: unknown): string {
  const next = safeNextPath(path);
  return next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
}
