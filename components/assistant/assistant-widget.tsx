"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import AssistantLauncher from "./assistant-launcher";
import type { AssistantPanelProps } from "./assistant-panel";
import { DEFAULT_POSITION, type LauncherPosition, loadPosition, savePosition } from "./launcher-position";

/** Mã khung chat chỉ tải khi mở lần đầu. */
const AssistantPanel = dynamic<AssistantPanelProps>(
  () =>
    // Mất mạng / vừa deploy bản mới: báo trong khung chat, không để cả trang văng lỗi.
    import("./assistant-panel").catch(() => ({ default: PanelLoadError })),
  { ssr: false, loading: PanelLoading },
);

function PanelLoading() {
  return (
    <div role="status" className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
      Đang mở trợ lý…
    </div>
  );
}

function PanelLoadError({ onClose }: AssistantPanelProps) {
  return (
    <div role="alert" className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center text-sm text-slate-600">
      <p>Không mở được trợ lý. Kiểm tra mạng rồi tải lại trang (lưu nội dung đang nhập trước).</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 font-semibold hover:bg-slate-50">
          Đóng
        </button>
        <button type="button" onClick={() => window.location.reload()} className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark">
          Tải lại trang
        </button>
      </div>
    </div>
  );
}

/** Dưới `lg` nút nổi che ô nhập và nút gửi của các form dài này. */
const HIDDEN_ON_MOBILE = ["/leave/new", "/out-office/new"];

/**
 * Khung chat theo cỡ màn hình, mở cùng phía với nút:
 * điện thoại gần kín bề ngang, máy tính bảng nằm trên thanh điều hướng, máy tính cao tới dưới thanh trên cùng,
 * màn hình lớn thì rộng hơn. Điện thoại xoay ngang (thấp hơn 30rem): dùng hết chiều cao.
 */
const FRAME_CLASS =
  "fixed inset-x-2 bottom-[calc(0.5rem+var(--safe-bottom))] z-50 h-[min(40rem,calc(var(--app-vh)-1rem-var(--safe-bottom)))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:bottom-[calc(5rem+var(--safe-bottom))] sm:h-[min(42rem,calc(var(--app-vh)-10rem-var(--safe-bottom)))] sm:w-[27rem] lg:bottom-6 lg:h-[min(44rem,calc(var(--app-vh)-6.5rem))] lg:w-[28rem] 2xl:h-[min(46rem,calc(var(--app-vh)-6.5rem))] 2xl:w-[32rem] [@media(max-height:30rem)]:!bottom-2 [@media(max-height:30rem)]:!h-[calc(var(--app-vh)-1rem)]";
const FRAME_SIDE_CLASS = {
  left: "sm:left-6 sm:right-auto lg:left-[19.5rem]",
  right: "sm:left-auto sm:right-6",
};

interface AssistantWidgetProps {
  userId: string;
  suggestions: string[];
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

/** Nút trợ lý kéo được + khung chat. */
export default function AssistantWidget({ userId, suggestions, open, onOpen, onClose }: AssistantWidgetProps) {
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);
  const pathname = usePathname();

  // Chỗ đã lưu chỉ đọc được ở trình duyệt nên lần vẽ đầu dùng chỗ mặc định.
  const [position, setPosition] = useState(DEFAULT_POSITION);
  useEffect(() => setPosition(loadPosition()), []);
  function moveLauncher(next: LauncherPosition) {
    setPosition(next);
    savePosition(next);
  }

  // Nút ẩn khi khung mở: đóng khung thì trả con trỏ bàn phím về nút.
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !open) buttonRef.current?.focus({ preventScroll: true });
    wasOpenRef.current = open;
  }, [open]);

  return (
    <>
      {opened && (
        <div className={`${FRAME_CLASS} ${FRAME_SIDE_CLASS[position.side]} ${open ? "" : "hidden"}`}>
          <AssistantPanel key={userId} userId={userId} suggestions={suggestions} open={open} onClose={onClose} />
        </div>
      )}
      <AssistantLauncher
        buttonRef={buttonRef}
        position={position}
        onMove={moveLauncher}
        onOpen={onOpen}
        hidden={open}
        hiddenBelowLg={HIDDEN_ON_MOBILE.includes(pathname)}
      />
    </>
  );
}
