"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { LoaderCircle, MessageCircle } from "lucide-react";
import type { AssistantPanelProps } from "./assistant-panel";
import { PANEL_FRAME_CLASS } from "./panel-frame";

/** Mã khung chat chỉ tải khi mở lần đầu. */
const AssistantPanel = dynamic<AssistantPanelProps>(
  () =>
    // Mất mạng / vừa deploy bản mới: báo trong khung chat, không để cả trang văng lỗi.
    import("./assistant-panel").catch(() => ({ default: PanelLoadError })),
  { ssr: false, loading: PanelLoading },
);

function PanelLoading() {
  return (
    <div role="status" className={`${PANEL_FRAME_CLASS} flex items-center justify-center gap-2 text-sm text-slate-500`}>
      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
      Đang mở trợ lý…
    </div>
  );
}

function PanelLoadError({ open }: AssistantPanelProps) {
  if (!open) return null;
  return (
    <div role="alert" className={`${PANEL_FRAME_CLASS} flex flex-col items-center justify-center gap-4 p-6 text-center text-sm text-slate-600`}>
      <p>Không mở được trợ lý. Kiểm tra mạng rồi tải lại trang (lưu nội dung đang nhập trước).</p>
      <button type="button" onClick={() => window.location.reload()} className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark">
        Tải lại trang
      </button>
    </div>
  );
}

/** Dưới `lg` nút nổi che ô nhập và nút gửi của các form dài này. */
const HIDDEN_ON_MOBILE = ["/leave/new", "/out-office/new"];

interface AssistantWidgetProps {
  userId: string;
  suggestions: string[];
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}

/** Cuộn xuống đọc thì ẩn nút nổi cho khỏi che nội dung; cuộn lên hoặc tới cuối trang thì hiện lại. */
function useHiddenWhileScrollingDown() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 24;
      if (y < 80 || atEnd) setHidden(false);
      else if (Math.abs(y - last) < 12) return;
      else setHidden(y > last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return hidden;
}

/** Khung chat + nút nổi trên điện thoại, máy tính bảng. Từ `lg` nút mở nằm ở chân menu trái. */
export default function AssistantWidget({ userId, suggestions, open, onToggle, onClose }: AssistantWidgetProps) {
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);
  const pathname = usePathname();
  const scrolledAway = useHiddenWhileScrollingDown();
  const removed = !open && HIDDEN_ON_MOBILE.includes(pathname);

  return (
    <>
      {opened && (
        <AssistantPanel key={userId} userId={userId} suggestions={suggestions} open={open} onClose={onClose} />
      )}
      <button
        type="button"
        onClick={onToggle}
        aria-label={open ? "Đóng trợ lý AI" : "Mở trợ lý AI"}
        aria-expanded={open}
        className={`fixed bottom-[calc(5rem+var(--safe-bottom))] right-[calc(1rem+env(safe-area-inset-right,0px))] z-30 h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-lg transition hover:bg-brand-dark lg:hidden ${removed ? "hidden" : "inline-flex"} ${scrolledAway && !open ? "pointer-events-none translate-y-4 opacity-0 focus-visible:pointer-events-auto focus-visible:translate-y-0 focus-visible:opacity-100" : ""}`}
      >
        <MessageCircle className="h-5 w-5" aria-hidden />
      </button>
    </>
  );
}
