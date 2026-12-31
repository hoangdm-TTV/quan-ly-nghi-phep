"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { formatDateTimeVN } from "@/lib/date-time";
import type { NotificationItem } from "@/lib/dashboard/updates";
import type { NotificationFeed } from "@/components/dashboard/use-updates";
import EmptyState from "@/components/shared/empty-state";
import { useDismiss } from "@/components/shared/use-dismiss";

interface NotificationBellProps {
  /** Lượt hỏi nền của DashboardShell cập nhật; ở đây chỉ hiện và đánh dấu đã đọc. */
  feed: NotificationFeed;
  onFeedChange: Dispatch<SetStateAction<NotificationFeed>>;
  onRetry: () => void;
}

export default function NotificationBell({ feed, onFeedChange, onRetry }: NotificationBellProps) {
  const { items, unread, status } = feed;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  useDismiss(containerRef, () => setOpen(false), open);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState("");

  async function markRead(item: NotificationItem) {
    if (!item.read_at) {
      onFeedChange((current) => ({
        ...current,
        unread: Math.max(0, current.unread - 1),
        items: current.items.map((entry) =>
          entry.id === item.id
            ? { ...entry, read_at: new Date().toISOString() }
            : entry,
        ),
      }));
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      }).catch(() => undefined);
    }
    setOpen(false);
    if (item.url) router.push(item.url);
  }

  async function markAllRead() {
    setLoading(true);
    setActionError("");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error(String(response.status));
      onFeedChange((current) => ({
        ...current,
        unread: 0,
        items: current.items.map((item) => ({
          ...item,
          read_at: item.read_at || new Date().toISOString(),
        })),
      }));
    } catch {
      setActionError("Không đánh dấu được. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Thông báo"
        aria-expanded={open}
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition hover:bg-slate-50 mouse:h-10 mouse:w-10"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-[10px] font-black leading-4 text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:w-auto">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-slate-900">Thông báo</p>
              <p className="text-[11px] text-slate-500">
                {unread
                  ? `${unread} thông báo chưa đọc`
                  : "Bạn đã xem hết thông báo"}
              </p>
            </div>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                disabled={loading}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-bold text-brand hover:underline mouse:min-h-0 sm:py-1.5"
              >
                {loading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <CheckCheck className="h-3 w-3" />
                )}{" "}
                Đọc tất cả
              </button>
            )}
          </div>
          <div className="max-h-[min(24rem,calc(var(--app-vh)-10rem))] overflow-y-auto max-lg:max-h-[min(24rem,calc(var(--app-vh)-17rem))]">
            {actionError && (
              <p role="alert" className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-700">
                {actionError}
              </p>
            )}
            {status === "idle" && items.length === 0 ? (
              <p className="flex items-center justify-center gap-2 p-6 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                Đang tải thông báo...
              </p>
            ) : status === "error" && items.length === 0 ? (
              <div role="alert" className="p-6 text-center text-xs text-slate-600">
                <p>Không tải được thông báo. Kiểm tra kết nối mạng.</p>
                <button
                  type="button"
                  onClick={() => {
                    onFeedChange((current) => ({ ...current, status: "idle" }));
                    onRetry();
                  }}
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-3 font-semibold text-slate-700 hover:bg-slate-50 mouse:min-h-9"
                >
                  Thử lại
                </button>
              </div>
            ) : items.length === 0 ? (
              <EmptyState variant="inline" title="Chưa có thông báo nào." className="py-6 text-xs" />
            ) : (
              items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => markRead(item)}
                  className={`block w-full border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 ${item.read_at ? "bg-white" : "bg-emerald-50/50"}`}
                >
                  <div className="flex gap-2">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.read_at ? "bg-slate-200" : "bg-emerald-500"}`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {item.body}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {formatDateTimeVN(item.created_at)}
                      </p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
