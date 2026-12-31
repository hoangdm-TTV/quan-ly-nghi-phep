import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUpdatePoller, isFullRefreshDue, pollDelay } from "@/lib/dashboard/update-poller";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-31T01:00:00Z") }));
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** Mở một tab giả; `asked` là giây (từ lúc mở) của từng lượt hỏi, mỗi lượt được trả lời sau `answerMs`. */
function openTab(hasQueue: boolean, { visible = true, answerMs = 0 } = {}) {
  const openedAt = Date.now();
  const tab = { visible, answerMs, asked: [] as number[], signals: [] as AbortSignal[], interactedAt: 0 };
  const poller = createUpdatePoller({
    hasQueue,
    isVisible: () => tab.visible,
    ask: async (signal, interactedAt) => {
      tab.asked.push((Date.now() - openedAt) / SECOND);
      tab.signals.push(signal);
      tab.interactedAt = interactedAt;
      if (tab.answerMs) await new Promise((resolve) => setTimeout(resolve, tab.answerMs));
    },
  });
  poller.askNow();
  return { tab, poller };
}

describe("người có hàng đợi", () => {
  it("không bao giờ để cách quá 15 giây, kể cả không ai chạm vào máy cả ngày", async () => {
    const { tab } = openTab(true);
    await wait(8 * HOUR);
    const gaps = tab.asked.slice(1).map((at, index) => at - tab.asked[index]);
    // Còn dư ít nhất 1 giây cho mạng và hiển thị.
    expect(Math.max(...gaps)).toBeLessThanOrEqual(14);
    expect(tab.asked.length).toBeGreaterThan(8 * 60 * 4);
  });

  it("thao tác liên tục không làm hỏi dày hơn", async () => {
    const { tab, poller } = openTab(true);
    for (let i = 0; i < 600; i++) {
      await wait(SECOND / 10);
      poller.touch();
    }
    expect(tab.asked).toEqual([0, 14, 28, 42, 56]);
  });

  it("máy chủ trả lời chậm hơn nhịp hỏi: không hỏi chồng, lượt đang chờ vẫn được nhận", async () => {
    const { tab } = openTab(true, { answerMs: 20 * SECOND });
    await wait(MINUTE);
    expect(tab.asked).toEqual([0, 28, 56]);
    expect(tab.signals.some((signal) => signal.aborted)).toBe(false);
  });

  it("lượt hỏi bị treo: bỏ rồi hỏi lại, máy chủ đáp lại bình thường thì về nhịp cũ", async () => {
    const { tab } = openTab(true, { answerMs: HOUR });
    await wait(20 * SECOND);
    tab.answerMs = 0;
    await wait(40 * SECOND);
    expect(tab.asked).toEqual([0, 28, 42, 56]);
    expect(tab.signals.map((signal) => signal.aborted)).toEqual([true, false, false, false]);
  });
});

describe("người chỉ có đơn của mình", () => {
  it("không thao tác: giãn dần 1, 2, 4 rồi 5 phút", async () => {
    const { tab } = openTab(false);
    await wait(20 * MINUTE);
    expect(tab.asked).toEqual([0, 60, 120, 240, 480, 780, 1080]);
  });

  it("đang thao tác: đều mỗi phút", async () => {
    const { tab, poller } = openTab(false);
    for (let i = 0; i < 30; i++) {
      await wait(10 * SECOND);
      poller.touch();
    }
    expect(tab.asked).toEqual([0, 60, 120, 180, 240, 300]);
  });

  it("thao tác lại khi đã quá nhịp thường: hỏi ngay, rồi về nhịp 1 phút", async () => {
    const { tab, poller } = openTab(false);
    await wait(400 * SECOND); // lượt gần nhất ở giây 240, lượt sau hẹn giây 480
    poller.touch();
    await wait(0);
    expect(tab.asked).toEqual([0, 60, 120, 240, 400]);
    expect(tab.interactedAt).toBe(Date.now());
    await wait(MINUTE);
    expect(tab.asked.at(-1)).toBe(460);
  });

  it("thao tác lại khi chưa quá nhịp thường: không hỏi thêm, chỉ kéo lượt sau về 1 phút", async () => {
    const { tab, poller } = openTab(false);
    await wait(270 * SECOND);
    poller.touch();
    await wait(29 * SECOND);
    expect(tab.asked).toEqual([0, 60, 120, 240]);
    await wait(SECOND);
    expect(tab.asked.at(-1)).toBe(300);
  });
});

describe.each([
  ["có hàng đợi", true],
  ["không có hàng đợi", false],
])("ẩn và hiện lại tab (%s)", (_name, hasQueue) => {
  it("tab ẩn thì không hỏi; hiện lại thì hỏi ngay, đúng một lần cho cả loạt sự kiện", async () => {
    const { tab, poller } = openTab(hasQueue);
    await wait(5 * SECOND);
    tab.visible = false;
    poller.resume(); // visibilitychange lúc ẩn
    await wait(HOUR);
    expect(tab.asked).toEqual([0]);

    tab.visible = true;
    poller.resume(); // visibilitychange
    await wait(50);
    poller.resume(); // focus
    poller.resume(); // pageshow
    expect(tab.asked).toEqual([0, 3605]);
    await wait(pollDelay(hasQueue, 0));
    expect(tab.asked).toHaveLength(3);
  });

  it("quay lại ngay sau một lượt hỏi vẫn hỏi lại, bỏ lượt cũ nếu còn treo", async () => {
    const { tab, poller } = openTab(hasQueue, { answerMs: HOUR });
    await wait(2 * SECOND);
    poller.resume();
    expect(tab.asked).toEqual([0, 2]);
    expect(tab.signals.map((signal) => signal.aborted)).toEqual([true, false]);
  });

  it("mở trong tab nền: chưa hỏi; trình duyệt không báo lúc hiện lại thì lượt hẹn giờ vẫn hỏi", async () => {
    const { tab } = openTab(hasQueue, { visible: false });
    await wait(30 * SECOND);
    expect(tab.asked).toEqual([]);
    tab.visible = true;
    await wait(pollDelay(hasQueue, 0));
    expect(tab.asked).toHaveLength(1);
  });

  it("dừng: huỷ lượt đang chờ và không hỏi nữa", async () => {
    const { tab, poller } = openTab(hasQueue, { answerMs: 5 * SECOND });
    poller.stop();
    expect(tab.signals[0].aborted).toBe(true);
    await wait(HOUR);
    expect(tab.asked).toEqual([0]);
  });
});

describe("tải lại cả trang khi không có tin mới", () => {
  it.each([
    ["vừa tải, đang thao tác", 1, 0, false],
    ["quá 5 phút, có thao tác từ lần tải trước", 5, 4, true],
    ["quá 5 phút nhưng không ai thao tác", 6, 6, false],
    ["quá 30 phút, không ai thao tác", 30, 45, true],
  ])("%s", (_name, refreshedMinutesAgo, interactedMinutesAgo, expected) => {
    const now = Date.now();
    expect(isFullRefreshDue(now - refreshedMinutesAgo * MINUTE, now - interactedMinutesAgo * MINUTE)).toBe(expected);
  });
});
