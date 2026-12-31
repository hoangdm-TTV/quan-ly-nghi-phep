/**
 * Lịch hỏi nền của một tab: khi nào hỏi máy chủ "có gì mới". Không đụng tới React hay DOM để test được bằng
 * đồng hồ giả; phần nối với trang nằm ở components/dashboard/use-updates.ts.
 */

/** Người có hàng đợi phải thấy đơn mới trong 15 giây: chừa 1 giây cho mạng và hiển thị, và không bao giờ giãn. */
export const QUEUE_POLL_MS = 14_000;
/** Người chỉ có đơn của mình: đang dùng thì 1 phút, không thao tác thì giãn dần tới 5 phút. */
export const POLL_MS = 60_000;
export const MAX_POLL_MS = 5 * 60_000;

/** Tải lại cả trang (chạy lại mọi truy vấn của trang) dù không có tin gì mới. */
const FULL_REFRESH_MS = 5 * 60_000;
const IDLE_FULL_REFRESH_MS = 30 * 60_000;

/** Lượt trước chưa có trả lời thì tới hẹn vẫn nhường, để máy chủ đang chậm không bị dồn thêm; quá mức này là treo. */
const STUCK_MS = 25_000;

/** Quay lại tab thường phát visibilitychange, focus, pageshow liền nhau: chỉ tính là một lần. */
const SAME_RETURN_MS = 1_000;

/** Không thao tác bao lâu thì lượt sau cách bấy lâu: 1, 2, 4 rồi 5 phút. */
export function pollDelay(hasQueue: boolean, idleMs: number): number {
  return hasQueue ? QUEUE_POLL_MS : Math.min(Math.max(POLL_MS, idleMs), MAX_POLL_MS);
}

/** Từ lần tải trước chưa ai thao tác thì không vội: có thông báo hoặc đơn mới trang vẫn tải lại ngay. */
export function isFullRefreshDue(refreshedAt: number, interactedAt: number): boolean {
  return Date.now() - refreshedAt >= (interactedAt > refreshedAt ? FULL_REFRESH_MS : IDLE_FULL_REFRESH_MS);
}

type PollerOptions = {
  hasQueue: boolean;
  isVisible: () => boolean;
  /**
   * Xong khi đã xử lý câu trả lời. `signal` bị huỷ khi có lượt hỏi mới hơn hoặc khi dừng; `interactedAt` là lần
   * thao tác gần nhất.
   */
  ask: (signal: AbortSignal, interactedAt: number) => Promise<void>;
};

export function createUpdatePoller({ hasQueue, isVisible, ask }: PollerOptions) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: AbortController | undefined;
  let interactedAt = Date.now();
  let askedAt = -Infinity;
  let delay = 0;

  const schedule = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(onTimer, ms);
  };

  const scheduleNext = () => {
    delay = pollDelay(hasQueue, Date.now() - interactedAt);
    schedule(delay);
  };

  function onTimer() {
    if (pending && Date.now() - askedAt < STUCK_MS) scheduleNext();
    else askNow();
  }

  function askNow() {
    // Hẹn lượt sau trước khi hỏi để máy chủ trả lời chậm cũng không làm trễ nhịp. Tab ẩn thì không hỏi nhưng vẫn
    // giữ hẹn giờ, phòng khi trình duyệt không báo lúc hiện lại.
    scheduleNext();
    if (!isVisible()) return;
    askedAt = Date.now();
    // Lượt cũ còn treo (vd. iPhone vừa mở lại app từ nền): bỏ, chỉ nhận câu trả lời của lượt mới.
    pending?.abort();
    const current = new AbortController();
    pending = current;
    void ask(current.signal, interactedAt).finally(() => {
      if (pending === current) pending = undefined;
    });
  }

  /** Người dùng vừa thao tác: đang giãn thì về nhịp thường, đã quá nhịp thường thì hỏi ngay. */
  function touch() {
    interactedAt = Date.now();
    const normalDelay = pollDelay(hasQueue, 0);
    if (delay <= normalDelay) return;
    delay = normalDelay;
    schedule(Math.max(0, askedAt + normalDelay - Date.now()));
  }

  /** Vừa quay lại tab: hỏi ngay. */
  function resume() {
    if (!isVisible()) return;
    touch();
    if (Date.now() - askedAt >= SAME_RETURN_MS) askNow();
  }

  function stop() {
    clearTimeout(timer);
    pending?.abort();
  }

  return { askNow, touch, resume, stop };
}

export type UpdatePoller = ReturnType<typeof createUpdatePoller>;
