/**
 * Bù những hàm trình duyệt mà điện thoại đời cũ chưa có (mốc hỗ trợ: iOS 12.5, Chrome 66). `instrumentation-client.ts`
 * nạp tệp này trước khi app chạy, nên phần còn lại của app cứ gọi hàm chuẩn. Máy mới đã có đủ thì không đổi gì.
 */

/** iOS < 16, Chrome < 76. Bấm hộ một nút gửi ẩn để trình duyệt vẫn kiểm tra ô bắt buộc và phát sự kiện submit. */
function requestSubmit(this: HTMLFormElement, submitter?: HTMLElement | null) {
  if (submitter) return submitter.click();
  const button = document.createElement("button");
  button.type = "submit";
  button.hidden = true;
  this.appendChild(button);
  button.click();
  this.removeChild(button);
}

const POINTER_EVENTS: Record<string, string> = {
  touchstart: "pointerdown",
  touchmove: "pointermove",
  touchend: "pointerup",
  touchcancel: "pointercancel",
};

/**
 * iOS < 13 chưa có Pointer Events (ô ký tên, nút trợ lý kéo được, bấm ra ngoài để đóng menu): phát lại từ sự kiện chạm.
 * Sự kiện chạm luôn về đúng phần tử đã chạm lúc đầu nên `setPointerCapture` không phải làm gì.
 */
function emulatePointerEvents() {
  const forward = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    const target = event.target;
    if (!touch || !(target instanceof Element)) return;
    const type = POINTER_EVENTS[event.type];
    const pointer = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: touch.clientX,
      clientY: touch.clientY,
      button: type === "pointermove" ? -1 : 0,
      buttons: type === "pointerdown" || type === "pointermove" ? 1 : 0,
    });
    Object.defineProperties(pointer, {
      pointerId: { value: touch.identifier },
      pointerType: { value: "touch" },
      isPrimary: { value: event.touches.length <= 1 },
    });
    target.dispatchEvent(pointer);
    // Các bản này cũng chưa hiểu `touch-action: none`: tự chặn cuộn trang, nếu không thì vừa ký vừa trôi trang.
    if (event.type === "touchmove" && event.cancelable && target.closest(".touch-none")) event.preventDefault();
  };
  for (const type of Object.keys(POINTER_EVENTS)) {
    document.addEventListener(type, forward as EventListener, { capture: true, passive: false });
  }
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
}

/** iOS < 14.5, Chrome < 84: `gap` chỉ chạy với grid. Đánh dấu để CSS trong tailwind.config.ts dùng margin thay. */
function markMissingFlexGap() {
  const root = document.documentElement;
  const box = document.createElement("div");
  box.style.cssText = "position:absolute;visibility:hidden;display:flex;flex-direction:column;row-gap:1px";
  box.appendChild(document.createElement("div"));
  box.appendChild(document.createElement("div"));
  root.appendChild(box);
  if (box.scrollHeight !== 1) root.setAttribute("data-flex-gap", "none");
  root.removeChild(box);
}

/** Chrome < 72 mặc định không gửi cookie khi gọi `fetch`, nên API nào cũng báo chưa đăng nhập; cũng chưa gửi được JSON kèm `keepalive`. */
function sendCookiesByDefault() {
  if (new Request("/").credentials !== "omit") return;
  const nativeFetch = window.fetch;
  window.fetch = (input, init) =>
    nativeFetch.call(window, input, input instanceof Request ? init : { credentials: "same-origin", ...init, keepalive: false });
}

export function supportOldBrowsers() {
  const scope = window as unknown as Record<string, unknown>;
  scope.globalThis ??= window;
  scope.queueMicrotask ??= (task: () => void) => void Promise.resolve().then(task);
  // iOS < 15, Chrome < 67: React hỏi "có phải BigInt64Array không" với mọi form gửi lên máy chủ, kể cả đăng nhập.
  scope.BigInt64Array ??= class {};
  scope.BigUint64Array ??= class {};

  HTMLFormElement.prototype.requestSubmit ??= requestSubmit;

  // iOS < 14 chỉ có addListener.
  const media = window.MediaQueryList?.prototype as MediaQueryList | undefined;
  if (media && !("addEventListener" in media)) {
    const old = media as MediaQueryList;
    old.addEventListener = function (this: MediaQueryList, _type: string, listener: unknown) {
      this.addListener(listener as (event: MediaQueryListEvent) => void);
    };
    old.removeEventListener = function (this: MediaQueryList, _type: string, listener: unknown) {
      this.removeListener(listener as (event: MediaQueryListEvent) => void);
    };
  }

  if (!("PointerEvent" in window)) emulatePointerEvents();
  sendCookiesByDefault();
  markMissingFlexGap();
}
