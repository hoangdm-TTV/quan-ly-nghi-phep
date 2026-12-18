import { createHash } from "node:crypto";

/**
 * Lưu tạm câu trả lời AI trong bộ nhớ máy chủ: hỏi lại đúng câu đó (vd. bấm câu gợi ý) → trả ngay, không gọi Gemini.
 * Khoá gồm cả đoạn tài liệu tìm được + dữ liệu người dùng + số liệu tổng hợp + giờ hiện tại (giờ VN), nên:
 * - tài liệu docs/ hoặc dữ liệu đơn thay đổi → khoá khác → tự hỏi lại AI;
 * - sang giờ mới → hết dùng (câu "ai đang ra ngoài", "hôm nay" không bị trả kết quả cũ quá 1 giờ).
 */

const TTL_MS = 60 * 60 * 1000;
const MAX_ENTRIES = 500;

type Entry = { answer: string; model: string; expiresAt: number };
const store = new Map<string, Entry>();

function currentHourInVietnam() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).format(new Date());
}

export function answerCacheKey(parts: {
  knowledgeBase: string;
  context: unknown;
  scopeStats: unknown;
  messages: Array<{ role: string; content: string }>;
}): string {
  const payload = JSON.stringify({
    hour: currentHourInVietnam(),
    kb: parts.knowledgeBase,
    context: parts.context,
    scope: parts.scopeStats,
    // Viết hoa/thường, dấu cách thừa không làm khác câu hỏi.
    messages: parts.messages.map((message) => [message.role, message.content.trim().replace(/\s+/g, " ").toLocaleLowerCase("vi")]),
  });
  return createHash("sha256").update(payload).digest("hex");
}

export function getCachedAnswer(key: string): Entry | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return entry;
}

export function setCachedAnswer(key: string, answer: string, model: string) {
  store.delete(key);
  store.set(key, { answer, model, expiresAt: Date.now() + TTL_MS });
  // Map giữ thứ tự thêm vào → xoá mục cũ nhất khi đầy.
  while (store.size > MAX_ENTRIES) store.delete(store.keys().next().value as string);
}
