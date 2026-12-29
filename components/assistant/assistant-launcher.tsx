"use client";

import { type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { ASSISTANT_NAME } from "@/lib/assistant/name";
import { clamp, type LauncherPosition, snapPosition } from "./launcher-position";

/** Nhích quá chừng này (px) mới tính là kéo, ít hơn vẫn là bấm. */
const DRAG_THRESHOLD = 8;
const SCREEN_MARGIN = 8;
const KEYBOARD_STEP = 0.1;

/** Cuộn xuống đọc thì ẩn nút cho khỏi che nội dung; cuộn lên hoặc tới cuối trang thì hiện lại. */
function useHiddenWhileScrollingDown() {
  const [scrolledAway, setScrolledAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 24;
      if (y < 80 || atEnd) setScrolledAway(false);
      else if (Math.abs(y - last) < 12) return;
      else setScrolledAway(y > last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return scrolledAway;
}

interface AssistantLauncherProps {
  buttonRef: RefObject<HTMLButtonElement | null>;
  position: LauncherPosition;
  onMove: (position: LauncherPosition) => void;
  onOpen: () => void;
  /** Khung chat đang mở: ẩn nút (đóng bằng nút X trong khung). */
  hidden: boolean;
  /** Trang có form dài: ẩn nút dưới `lg`. */
  hiddenBelowLg: boolean;
}

/**
 * Nút nổi kiểu nút Home ảo của iPhone: kéo tới đâu cũng được, thả ra thì trượt về cạnh gần nhất.
 * Vùng đi lại nằm giữa thanh trên cùng và thanh điều hướng dưới; máy tính thì bên phải menu trái.
 */
export default function AssistantLauncher({ buttonRef, position, onMove, onOpen, hidden, hiddenBelowLg }: AssistantLauncherProps) {
  const scrolledAway = useHiddenWhileScrollingDown();
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; rect: DOMRect; moved: boolean } | null>(null);
  /** Vừa kéo xong: trình duyệt vẫn bắn thêm một `click`, phải bỏ qua. */
  const justDraggedRef = useRef(false);

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    justDraggedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rect: event.currentTarget.getBoundingClientRect(),
      moved: false,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      setDragging(true);
    }
    const { rect } = drag;
    const x = clamp(dx, SCREEN_MARGIN - rect.left, window.innerWidth - SCREEN_MARGIN - rect.right);
    const y = clamp(dy, SCREEN_MARGIN - rect.top, window.innerHeight - SCREEN_MARGIN - rect.bottom);
    // Ghi thẳng vào DOM: không render lại theo từng nhịp ngón tay.
    event.currentTarget.style.transform = `translate(${x}px, ${y}px)`;
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) return;
    justDraggedRef.current = true;
    setDragging(false);

    const button = event.currentTarget;
    const dropped = button.getBoundingClientRect();
    button.style.transform = "";
    // Hỏi trình duyệt hai đầu mút thay vì tính lại các khoảng cách đã khai báo trong class.
    const topAt = (up: number) => {
      button.style.setProperty("--up", String(up));
      return button.getBoundingClientRect().top;
    };
    const content = document.getElementById("noi-dung")?.getBoundingClientRect();
    const next = snapPosition(
      { centerX: dropped.left + dropped.width / 2, top: dropped.top },
      { left: content?.left ?? 0, right: content?.right ?? window.innerWidth, highestTop: topAt(1), lowestTop: topAt(0) },
    );
    button.style.setProperty("--up", String(position.up));
    slideFromRef.current = dropped;
    onMove(next);
  }

  /** Chỗ vừa thả tay, để trượt từ đó về cạnh sau khi vị trí mới đã áp dụng. */
  const slideFromRef = useRef<DOMRect | null>(null);
  useEffect(() => {
    const from = slideFromRef.current;
    const button = buttonRef.current;
    slideFromRef.current = null;
    if (!from || !button || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = button.getBoundingClientRect();
    button.animate?.(
      [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "translate(0, 0)" }],
      { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  }, [position, buttonRef]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const moves: Record<string, LauncherPosition> = {
      ArrowLeft: { ...position, side: "left" },
      ArrowRight: { ...position, side: "right" },
      ArrowUp: { ...position, up: clamp(position.up + KEYBOARD_STEP, 0, 1) },
      ArrowDown: { ...position, up: clamp(position.up - KEYBOARD_STEP, 0, 1) },
    };
    const next = moves[event.key];
    if (!next) return;
    event.preventDefault();
    onMove(next);
  }

  const sideClass =
    position.side === "left"
      ? "left-[calc(1rem+env(safe-area-inset-left,0px))] sm:left-6 lg:left-[19.5rem]"
      : "right-[calc(1rem+env(safe-area-inset-right,0px))] sm:right-6";

  return (
    <button
      ref={buttonRef}
      type="button"
      // Nút nằm trên link/ảnh: không chặn thì chuột kéo luôn link bên dưới và cắt ngang việc kéo nút.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
      onClick={(event) => {
        // detail = 0: bấm bằng bàn phím, không liên quan lần kéo trước.
        if (justDraggedRef.current && event.detail !== 0) return;
        onOpen();
      }}
      aria-label={`Mở ${ASSISTANT_NAME}`}
      title="Bấm để hỏi, kéo để đổi chỗ"
      style={{ "--up": position.up } as CSSProperties}
      className={`fixed bottom-[calc(var(--low)+(var(--app-vh)-var(--low)-var(--size)-5rem)*var(--up))] z-30 h-[var(--size)] min-w-[var(--size)] touch-none select-none items-center justify-center gap-2 rounded-full bg-brand font-semibold text-white shadow-lg ring-2 ring-white/70 transition-[opacity,background-color,box-shadow] [--low:calc(5rem+var(--safe-bottom))] [--size:3.25rem] [-webkit-touch-callout:none] hover:bg-brand-dark sm:px-5 sm:text-base sm:[--size:3.5rem] lg:[--low:1.5rem] ${sideClass} ${hidden ? "hidden" : hiddenBelowLg ? "hidden lg:inline-flex" : "inline-flex"} ${dragging ? "cursor-grabbing shadow-2xl" : "cursor-pointer"} ${scrolledAway && !dragging ? "pointer-events-none opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100" : ""}`}
    >
      <MessageCircle className="h-6 w-6 shrink-0" aria-hidden />
      <span className="hidden whitespace-nowrap sm:inline">{ASSISTANT_NAME}</span>
    </button>
  );
}
