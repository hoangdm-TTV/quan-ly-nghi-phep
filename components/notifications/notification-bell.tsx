"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { formatDateTimeVN } from "@/lib/date-time";
import EmptyState from "@/components/shared/empty-state";
import { useDismiss } from "@/components/shared/use-dismiss";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  url: string | null;
  read_at: string | null;
  created_at: string;
};

export default function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  useDismiss(containerRef, () => setOpen(false), open);
  const [loading, setLoading] = useState(false);
  // idle: chưa tải lần nào; ready: đã có dữ liệu; error: lần tải gần nhất thất bại.
  const [status, setStatus] = useState<"idle" | "ready" | "error">("idle");
  const [actionError, setActionError] = useState("");

  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json();
      setItems(data.notifications || []);
      setUnread(Number(data.unread || 0));
      setStatus("ready");
    } catch {
      // Thông báo là tính năng bổ trợ: chỉ báo lỗi trong khung thông báo, giữ dữ liệu cũ nếu có.
      setStatus((current) => (current === "ready" ? current : "error"));
    }
  }, []);

  useEffect(() => {
    let lastLoadedAt = 0;
    const load = () => {
      lastLoadedAt = Date.now();
      loadNotifications();
    };
    // Tab ẩn thì không gọi API; quay lại tab mà đã cũ ≥30s thì tải ngay.
    const loadIfVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastLoadedAt < 30_000) return;
      load();
    };

    load();
    const timer = window.setInterval(loadIfVisible, 60_000);
    document.addEventListener("visibilitychange", loadIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", loadIfVisible);
    };
  }, [loadNotifications]);

  async function markRead(item: NotificationItem) {
    if (!item.read_at) {
      setUnread((value) => Math.max(0, value - 1));
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, read_at: new Date().toISOString() }
            : entry,
        ),
      );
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
      setItems((current) =>
        current.map((item) => ({
          ...item,
          read_at: item.read_at || new Date().toISOString(),
        })),
      );
      setUnread(0);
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
                    setStatus("idle");
                    void loadNotifications();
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
