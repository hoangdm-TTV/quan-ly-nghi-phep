"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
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
      <button type="button" onClick={() => window.location.reload()} className="inline-flex min-h-11 items-center rounded-xl bg-[#005a3c] px-4 font-semibold text-white hover:bg-[#044e3f]">
        Tải lại trang
      </button>
    </div>
  );
}

interface AssistantWidgetProps {
  userId: string;
  suggestions: string[];
}

export default function AssistantWidget({ userId, suggestions }: AssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);

  function toggle() {
    setOpened(true);
    setOpen((value) => !value);
  }

  return (
    <>
      {opened && (
        <AssistantPanel key={userId} userId={userId} suggestions={suggestions} open={open} onClose={() => setOpen(false)} />
      )}
      <button type="button" onClick={toggle} aria-label={open ? "Đóng trợ lý AI" : "Mở trợ lý AI"} aria-expanded={open} className="fixed bottom-20 right-4 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-[#005a3c] px-4 text-sm font-semibold text-white shadow-lg transition hover:bg-[#044e3f] sm:right-6 lg:bottom-6 lg:z-50 lg:h-14"><MessageCircle className="h-5 w-5" /><span>Trợ lý AI</span></button>
    </>
  );
}
