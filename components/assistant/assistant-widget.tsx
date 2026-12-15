"use client";

import { FormEvent, useEffect, useState } from "react";
import { Bot, MessageCircle, Send, X, LoaderCircle, Sparkles, SquarePen } from "lucide-react";
import SimpleMarkdown from "./simple-markdown";

type Message = { role: "user" | "assistant"; content: string };

/** Số tin nhắn tối đa giữ lại (khớp giới hạn của API). */
const MAX_MESSAGES = 8;

/** Đọc lịch sử chat đã lưu trong tab hiện tại; bỏ qua dữ liệu hỏng. */
function loadHistory(key: string): Message[] {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(key) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Message =>
        (item?.role === "user" || item?.role === "assistant") && typeof item?.content === "string" && item.content.trim() !== "")
      .slice(-MAX_MESSAGES);
  } catch {
    return [];
  }
}

interface AssistantWidgetProps {
  /** Dùng làm khoá lưu lịch sử để đổi tài khoản không thấy lịch sử người trước. */
  userId: string;
  suggestions: string[];
}

export default function AssistantWidget({ userId, suggestions }: AssistantWidgetProps) {
  const storageKey = `assistant-chat:${userId}`;
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // sessionStorage chỉ có ở trình duyệt: nạp sau khi mount để tránh lệch HTML khi render server.
  useEffect(() => {
    setMessages(loadHistory(storageKey));
    setHistoryLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!historyLoaded) return;
    try {
      if (messages.length) sessionStorage.setItem(storageKey, JSON.stringify(messages));
      else sessionStorage.removeItem(storageKey);
    } catch {
      // Trình duyệt chặn/đầy bộ nhớ: bỏ qua, chat vẫn dùng được.
    }
  }, [messages, historyLoaded, storageKey]);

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
    try {
      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages }),
      });
      const data = await response.json().catch(() => null) as { answer?: string; error?: string } | null;
      if (!response.ok || !data?.answer) {
        throw new Error(data?.error || (response.status >= 500 ? "Máy chủ trợ lý đang bận hoặc phản hồi quá lâu. Vui lòng thử lại." : "Không gửi được câu hỏi."));
      }
      const answer = data.answer;
      setMessages((current) => [...current, { role: "assistant" as const, content: answer }].slice(-MAX_MESSAGES));
    } catch (err) {
      // Bỏ câu hỏi lỗi khỏi lịch sử (tránh 2 tin "user" liên tiếp) và trả lại ô nhập để gửi lại.
      setMessages(messages);
      setInput(content);
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  return (
    <>
      {open && (
        <section aria-label="Trợ lý AI" className="fixed bottom-36 right-4 z-50 flex h-[min(36rem,calc(100dvh-10rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:right-6 lg:bottom-24 lg:h-[min(38rem,calc(100dvh-8rem))]">
          <header className="flex items-center justify-between bg-[#005a3c] px-4 py-3 text-white">
            <div className="flex items-center gap-3"><span className="rounded-xl bg-white/15 p-2"><Bot className="h-5 w-5" /></span><div><p className="text-sm font-bold">Trợ lý AI</p><p className="text-xs text-emerald-100">Hỏi đáp nghỉ phép &amp; đơn từ</p></div></div>
            <div className="flex items-center gap-1">{messages.length > 0 && <button type="button" onClick={startNewChat} disabled={busy} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-50"><SquarePen className="h-5 w-5" /></button>}<button type="button" onClick={() => setOpen(false)} aria-label="Đóng trợ lý" className="rounded-lg p-2 hover:bg-white/10"><X className="h-5 w-5" /></button></div>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4" aria-live="polite">
            {messages.length === 0 && <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm"><div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800"><Sparkles className="h-4 w-4 text-emerald-700" />Xin chào{`!`}</div><p className="text-sm leading-relaxed text-slate-600">Tôi có thể giải thích quy định, tra cứu đơn của bạn và thống kê nghỉ phép, ra ngoài, đi muộn, về sớm trong phạm vi bạn được xem.</p><div className="mt-4 space-y-2">{suggestions.map((item) => <button key={item} type="button" onClick={() => void sendMessage(item)} className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 hover:border-emerald-300 hover:bg-emerald-50">{item}</button>)}</div></div>}
            {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${message.role === "user" ? "ml-auto whitespace-pre-wrap rounded-br-md bg-[#005a3c] text-white" : "mr-auto rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm"}`}>{message.role === "assistant" ? <SimpleMarkdown text={message.content} /> : message.content}</div>)}
            {busy && <div className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Đang suy nghĩ…</div>}
            {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
          </div>
          <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"><textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(input); } }} maxLength={2000} rows={1} placeholder="Nhập câu hỏi…" aria-label="Câu hỏi" className="max-h-24 min-h-11 flex-1 resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" /><button type="submit" disabled={busy || !input.trim()} aria-label="Gửi câu hỏi" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#005a3c] text-white transition hover:bg-[#044e3f] disabled:cursor-not-allowed disabled:opacity-50"><Send className="h-4 w-4" /></button></form>
          <p className="bg-white px-4 pb-2 text-[10px] text-slate-400">AI có thể trả lời chưa chính xác. Không dùng để phê duyệt đơn.</p>
        </section>
      )}
      <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? "Đóng trợ lý AI" : "Mở trợ lý AI"} aria-expanded={open} className="fixed bottom-20 right-4 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-[#005a3c] px-4 text-sm font-semibold text-white shadow-lg transition hover:bg-[#044e3f] sm:right-6 lg:bottom-6 lg:z-50 lg:h-14"><MessageCircle className="h-5 w-5" /><span>Trợ lý AI</span></button>
    </>
  );
}
