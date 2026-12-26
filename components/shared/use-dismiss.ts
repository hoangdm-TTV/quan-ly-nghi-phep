import { useEffect, useRef, type RefObject } from "react";

/** Đang mở hộp thoại thì Escape / bấm ra ngoài là của hộp thoại, không phải của lớp bên dưới. */
function isModalOpen() {
  return document.querySelector('[aria-modal="true"]') !== null;
}

/** Gọi `onEscape` khi nhấn Escape (bỏ qua khi có hộp thoại đang mở hoặc đang gõ dấu). */
export function useEscapeKey(onEscape: () => void, enabled: boolean) {
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    if (!enabled) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || isModalOpen()) return;
      onEscapeRef.current();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
}

/**
 * Đóng menu/khung thả xuống khi bấm ra ngoài `ref` hoặc nhấn Escape.
 * `ref` bọc cả nút mở (có `aria-expanded`) lẫn khung: bấm lại nút không bị tính là
 * "ra ngoài", và Escape trả focus về nút đó.
 */
export function useDismiss(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  enabled = true,
) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEscapeKey(() => {
    const trigger = ref.current?.querySelector<HTMLElement>('[aria-expanded="true"]');
    onClose();
    trigger?.focus();
  }, enabled);

  useEffect(() => {
    if (!enabled) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (ref.current?.contains(event.target as Node) || isModalOpen()) return;
      onCloseRef.current();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [ref, enabled]);
}
