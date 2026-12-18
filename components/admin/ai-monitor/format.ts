/** Hàm định dạng dùng chung cho trang Giám sát AI. */

export function formatSeconds(ms: number | null | undefined) {
  if (ms === null || ms === undefined) return "—";
  return `${(ms / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}s`;
}

export function formatPercent(part: number, total: number) {
  if (!total) return "—";
  return `${Math.round((part / total) * 100)}%`;
}

export function formatNumber(value: number) {
  return value.toLocaleString("vi-VN");
}

/** Tên tiếng Việt cho mã lỗi lưu trong ai_chat_logs.error_code / attempts.reason. */
export const ERROR_LABELS: Record<string, string> = {
  rate_limit: "Hết lượt gọi (429)",
  overloaded: "Model quá tải (5xx)",
  timeout: "Quá thời gian chờ",
  not_found: "Sai tên model / yêu cầu (400/404)",
  auth: "API key bị từ chối",
  empty: "Model trả về rỗng",
  bad_response: "Phản hồi không đọc được",
  network: "Lỗi mạng",
  cancelled: "Huỷ (model khác trả lời trước)",
  all_failed: "Mọi model đều lỗi",
  no_time: "Hết thời gian trước khi gọi model",
  not_configured: "Chưa cấu hình AI_API_KEY",
  load_user_data: "Lỗi truy vấn dữ liệu",
  load_knowledge_base: "Lỗi đọc tài liệu hướng dẫn",
  other: "Lỗi khác",
  unknown: "Không rõ",
};

export const errorLabel = (code: string | null | undefined) => (code ? ERROR_LABELS[code] ?? code : "—");

/** Mức tốc độ: ≤5s nhanh, ≤12s chấp nhận được, còn lại chậm. */
export function speedTone(ms: number | null | undefined) {
  if (ms === null || ms === undefined) return "text-slate-500";
  if (ms <= 5000) return "text-emerald-700";
  if (ms <= 12000) return "text-amber-700";
  return "text-rose-700";
}
