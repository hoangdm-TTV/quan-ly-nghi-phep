"use client";

import { FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Bot, Send, X, LoaderCircle, Sparkles, SquarePen, ThumbsUp, ThumbsDown } from "lucide-react";
import SimpleMarkdown from "./simple-markdown";
import {
  type ChatMessage as Message,
  MAX_CHAT_MESSAGES as MAX_MESSAGES,
  CHAT_CLEARED_EVENT,
  chatStorageKey,
  loadChatHistory,
  saveChatHistory,
  toApiMessages,
} from "./chat-storage";
import { ASSISTANT_NAME } from "@/lib/assistant/name";

export interface AssistantPanelProps {
  /** Dùng làm khoá lưu lịch sử để đổi tài khoản không thấy lịch sử người trước. */
  userId: string;
  suggestions: string[];
  /** Đóng khung chỉ ẩn đi: component vẫn mount để câu trả lời đang về không mất. */
  open: boolean;
  onClose: () => void;
}

/** Khung chat. Chỉ render ở trình duyệt (widget tải động với `ssr: false`). */
export default function AssistantPanel({ userId, suggestions, open, onClose }: AssistantPanelProps) {
  const storageKey = chatStorageKey(userId);
  const [messages, setMessages] = useState<Message[]>(() => loadChatHistory(storageKey));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  /** Đã gửi nhưng chưa có chữ nào của câu trả lời. */
  const [waiting, setWaiting] = useState(false);
  /** Nguồn dữ liệu trợ lý đang tra (hiện "Đang tra: …"). */
  const [lookingUp, setLookingUp] = useState<string[]>([]);
  const [error, setError] = useState("");

  /** Câu hỏi đang chờ trả lời; null khi rảnh. */
  const requestRef = useRef<AbortController | null>(null);

  // Không ghi trong lúc trả lời (mỗi chữ về là một lần đổi `messages`), chỉ ghi khi xong.
  useEffect(() => {
    if (!busy) saveChatHistory(storageKey, messages);
  }, [messages, busy, storageKey]);

  // Rời trang: huỷ câu trả lời đang về.
  useEffect(() => () => requestRef.current?.abort(), []);

  // Đăng xuất: huỷ và xoá cả tin trên màn hình, nếu không lịch sử vừa xoá sẽ bị ghi lại.
  useEffect(() => {
    const handleCleared = () => {
      requestRef.current?.abort();
      requestRef.current = null;
      setMessages([]);
      setError("");
      setBusy(false);
      setWaiting(false);
      setLookingUp([]);
    };
    window.addEventListener(CHAT_CLEARED_EVENT, handleCleared);
    return () => window.removeEventListener(CHAT_CLEARED_EVENT, handleCleared);
  }, []);

  function startNewChat() {
    if (busy) return;
    setMessages([]);
    setInput("");
    setError("");
  }

  async function sendMessage(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const nextMessages = [...messages, { role: "user" as const, content }].slice(-MAX_MESSAGES);
    setMessages(nextMessages);
    setInput("");
    setError("");
    setBusy(true);
    setWaiting(true);
    setLookingUp([]);
    let received = "";
    const controller = new AbortController();
    requestRef.current = controller;
    try {
      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: toApiMessages(nextMessages) }),
        signal: controller.signal,
      });
      const fallbackError = response.status >= 500 ? "Máy chủ trợ lý đang bận hoặc phản hồi quá lâu. Vui lòng thử lại." : "Không gửi được câu hỏi.";
      // Lỗi trước khi trả lời (đăng nhập, dữ liệu sai…) vẫn là JSON {error}.
      if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("ndjson")) {
        const data = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(data?.error || fallbackError);
      }

      // Câu trả lời đến dần (NDJSON): mỗi dòng {"type":"tool"|"delta"|"reset"|"done"|"error"}.
      const updateAnswer = (patch: Partial<Message>) =>
        setMessages((current) => {
          const last = current[current.length - 1];
          if (last?.role === "assistant" && last.streaming) return [...current.slice(0, -1), { ...last, ...patch }];
          return [...current, { role: "assistant" as const, content: "", streaming: true, ...patch }].slice(-MAX_MESSAGES);
        });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      let streamError = "";
      const handleLine = (line: string) => {
        if (!line.trim()) return;
        const event = JSON.parse(line) as { type: string; text?: string; logId?: string | null; error?: string; labels?: string[]; sources?: string[] };
        if (event.type === "tool" && event.labels?.length) {
          setLookingUp(event.labels);
        } else if (event.type === "delta" && event.text) {
          received += event.text;
          setWaiting(false);
          updateAnswer({ content: received });
        } else if (event.type === "reset") {
          // Model lỗi giữa chừng/đổi hướng: xoá phần chữ đã hiện, chờ câu trả lời mới.
          received = "";
          setWaiting(true);
          setMessages((current) => {
            const last = current[current.length - 1];
            return last?.role === "assistant" && last.streaming ? current.slice(0, -1) : current;
          });
        } else if (event.type === "done") {
          finished = true;
          updateAnswer({ content: received, logId: event.logId || undefined, streaming: false, sources: event.sources?.length ? event.sources : undefined });
        } else if (event.type === "error") {
          streamError = event.error || fallbackError;
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) return;
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          handleLine(buffer.slice(0, newline));
          buffer = buffer.slice(newline + 1);
        }
      }
      handleLine(buffer);
      if (!finished) throw new Error(streamError || "Câu trả lời bị gián đoạn. Vui lòng thử lại.");
    } catch (err) {
      if (controller.signal.aborted) return; // chủ động huỷ, không phải lỗi
      const message = err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";
      if (received) {
        // Đã hiện được một phần câu trả lời: giữ lại phần đó, báo lỗi bên dưới.
        setMessages((current) => current.map((item, index) => (index === current.length - 1 && item.streaming ? { ...item, streaming: false } : item)));
      } else {
        // Bỏ câu hỏi lỗi khỏi lịch sử (tránh 2 tin "user" liên tiếp) và trả lại ô nhập để gửi lại.
        setMessages(messages);
        setInput(content);
      }
      setError(message);
    } finally {
      // Đã huỷ thì nơi huỷ tự dọn trạng thái.
      if (requestRef.current === controller) {
        requestRef.current = null;
        setBusy(false);
        setWaiting(false);
        setLookingUp([]);
      }
    }
  }

  /** Chấm câu trả lời; bấm lại cùng nút để bỏ chấm. Lỗi mạng thì trả lại trạng thái cũ. */
  async function rateAnswer(logId: string, value: 1 | -1) {
    const previous = messages.find((message) => message.logId === logId)?.feedback;
    const next = previous === value ? undefined : value;
    const apply = (feedback: 1 | -1 | undefined) =>
      setMessages((current) => current.map((message) => (message.logId === logId ? { ...message, feedback } : message)));
    apply(next);
    try {
      const response = await fetch("/api/assistant/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logId, value: next ?? 0 }),
      });
      if (!response.ok) throw new Error();
    } catch {
      apply(previous);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  // Nút mở đã ẩn: đưa con trỏ vào ô hỏi. Máy cảm ứng thì không, kẻo bàn phím bật lên che gợi ý.
  const sectionRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!open) return;
    const usesMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    (usesMouse ? inputRef.current : sectionRef.current)?.focus({ preventScroll: true });
  }, [open]);

  if (!open) return null;

  return (
    <section ref={sectionRef} tabIndex={-1} aria-label={ASSISTANT_NAME} className="flex h-full flex-col outline-none">
      <header className="flex items-center justify-between bg-brand px-4 py-3 text-white">
        <div className="flex items-center gap-3"><span className="rounded-xl bg-white/15 p-2"><Bot className="h-5 w-5" /></span><div><p className="text-sm font-bold">{ASSISTANT_NAME}</p><p className="text-xs text-emerald-100">Hỏi đáp nghỉ phép &amp; đơn từ</p></div></div>
        <div className="flex items-center gap-1">{messages.length > 0 && <button type="button" onClick={startNewChat} disabled={busy} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10 disabled:opacity-50 mouse:h-9 mouse:w-9"><SquarePen className="h-5 w-5" /></button>}<button type="button" onClick={onClose} aria-label="Đóng trợ lý" className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10 mouse:h-9 mouse:w-9"><X className="h-5 w-5" /></button></div>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4" aria-live="polite">
        {messages.length === 0 && <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm"><div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800"><Sparkles className="h-4 w-4 text-emerald-700" />Xin chào{`!`}</div><p className="text-sm leading-relaxed text-slate-600">Tôi có thể giải thích quy định, tra cứu đơn của bạn và thống kê nghỉ phép, ra ngoài, đi muộn, về sớm trong phạm vi bạn được xem.</p><div className="mt-4 space-y-2">{suggestions.map((item) => <button key={item} type="button" onClick={() => void sendMessage(item)} className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 hover:border-emerald-300 sm:py-2.5 sm:text-sm hover:bg-emerald-50">{item}</button>)}</div></div>}
        {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${message.role === "user" ? "ml-auto whitespace-pre-wrap rounded-br-md bg-brand text-white" : "mr-auto rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm"}`}>{message.role === "assistant" ? <SimpleMarkdown text={message.content} /> : message.content}{message.role === "assistant" && message.sources?.length ? <p className="mt-1.5 text-[11px] text-slate-400">Đã tra: {message.sources.join(", ")}</p> : null}{message.role === "assistant" && message.logId && <div className="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-1.5"><span className="mr-1 text-[11px] text-slate-400">Trả lời đúng không?</span><FeedbackButton active={message.feedback === 1} label="Đúng, hữu ích" onClick={() => void rateAnswer(message.logId!, 1)}><ThumbsUp className="h-3.5 w-3.5" /></FeedbackButton><FeedbackButton active={message.feedback === -1} label="Sai hoặc chưa tốt" onClick={() => void rateAnswer(message.logId!, -1)}><ThumbsDown className="h-3.5 w-3.5" /></FeedbackButton></div>}</div>)}
        {waiting && <div className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle className="h-4 w-4 shrink-0 animate-spin" />{lookingUp.length ? `Đang tra: ${lookingUp.join(", ")}…` : "Đang suy nghĩ…"}</div>}
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
      </div>
      <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"><textarea ref={inputRef} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(input); } }} maxLength={2000} rows={1} placeholder="Nhập câu hỏi…" aria-label="Câu hỏi" className="max-h-24 min-h-11 flex-1 resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" /><button type="submit" disabled={busy || !input.trim()} aria-label="Gửi câu hỏi" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50"><Send className="h-4 w-4" /></button></form>
      <p className="bg-white px-4 pb-2 text-[10px] text-slate-400">AI có thể trả lời chưa chính xác. Không dùng để phê duyệt đơn.</p>
    </section>
  );
}

function FeedbackButton({ active, label, onClick, children }: { active: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={active} className={`inline-flex h-11 w-11 mouse:h-8 mouse:w-8 items-center justify-center rounded-lg transition ${active ? "bg-emerald-100 text-emerald-800" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"}`}>
      {children}
    </button>
  );
}
