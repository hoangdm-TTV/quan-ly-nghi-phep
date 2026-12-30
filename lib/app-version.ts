/** Mã bản build, ghi cố định vào cả code máy chủ lẫn trình duyệt lúc build (next.config.mjs). Trống khi chạy dev. */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";
