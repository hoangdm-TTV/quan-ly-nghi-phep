/** Lưu lịch sử chat trợ lý AI trong sessionStorage (chỉ dùng ở trình duyệt). */

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  /** Id nhật ký (ai_chat_logs) của câu trả lời AI, dùng để đánh giá 👍/👎. */
  logId?: string;
  feedback?: 1 | -1;
  /** Câu trả lời đang hiện dần (chưa nhận xong). */
  streaming?: boolean;
  /** Các nguồn trợ lý đã tra để trả lời ("Đã tra: Đơn nghỉ phép…"). */
  sources?: string[];
};

/** Số tin nhắn tối đa giữ lại (máy chủ chỉ gửi AI 16 tin gần nhất). */
export const MAX_CHAT_MESSAGES = 16;

/** Độ dài tối đa mỗi tin gửi lên API (khớp schema ở app/api/assistant/chat/route.ts). */
const MAX_API_MESSAGE_LENGTH = 2000;

const STORAGE_PREFIX = "assistant-chat:";

/** Bắn trên `window` khi xoá lịch sử, để khung chat đang mở huỷ câu trả lời và xoá theo. */
export const CHAT_CLEARED_EVENT = "assistant-chat-cleared";

export function chatStorageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

/**
 * Đọc lịch sử đã lưu; bỏ dữ liệu hỏng và câu hỏi cuối chưa có trả lời
 * (tải lại trang khi đang chờ), tránh gửi 2 tin "user" liên tiếp.
 */
export function loadChatHistory(key: string): ChatMessage[] {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(key) || "[]");
    if (!Array.isArray(parsed)) return [];
    const messages = parsed
      .filter(
        (item): item is ChatMessage =>
          (item?.role === "user" || item?.role === "assistant") &&
          typeof item?.content === "string" &&
          item.content.trim() !== "",
      )
      .slice(-MAX_CHAT_MESSAGES)
      .map(({ streaming: _streaming, ...item }) => item);
    while (messages.length && messages[messages.length - 1].role === "user") {
      messages.pop();
    }
    return messages;
  } catch {
    return [];
  }
}

export function saveChatHistory(key: string, messages: ChatMessage[]) {
  try {
    if (messages.length) sessionStorage.setItem(key, JSON.stringify(messages));
    else sessionStorage.removeItem(key);
  } catch {
    // Trình duyệt chặn/đầy bộ nhớ: bỏ qua, chat vẫn dùng được.
  }
}

/** Xoá lịch sử chat của mọi tài khoản trong tab (gọi khi đăng xuất). */
export function clearAllChatHistory() {
  window.dispatchEvent(new Event(CHAT_CLEARED_EVENT));
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    // Không truy cập được sessionStorage: không có gì để xoá.
  }
}

/** Câu trả lời AI có thể dài hơn giới hạn API: cắt bớt khi gửi lại làm ngữ cảnh. */
export function toApiMessages(messages: ChatMessage[]): Array<Pick<ChatMessage, "role" | "content">> {
  return messages.map(({ role, content }) => ({
    role,
    content: content.length > MAX_API_MESSAGE_LENGTH
      ? `${truncateUtf16(content, MAX_API_MESSAGE_LENGTH - 1)}…`
      : content,
  }));
}

/** Cắt theo đơn vị UTF-16 nhưng không để lại nửa cặp surrogate (emoji) ở cuối. */
function truncateUtf16(text: string, maxLength: number) {
  const cut = text.slice(0, maxLength);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}
