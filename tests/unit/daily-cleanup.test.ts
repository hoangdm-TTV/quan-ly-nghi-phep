/** Lịch dọn dữ liệu hằng ngày. Dọn đúng dòng quá hạn: xem tests/integration/daily-cleanup.test.ts. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/pool", () => ({ query: vi.fn(), pool: {} }));
vi.mock("@/lib/db/batches", () => ({ runInBatches: vi.fn() }));

import { runInBatches } from "@/lib/db/batches";
import { startDailyCleanupScheduler } from "@/lib/maintenance/daily-cleanup";

const HOUR = 60 * 60_000;
/** Bảng được dọn, theo thứ tự các câu lệnh đã chạy. */
const cleaned = () =>
  vi.mocked(runInBatches).mock.calls.map(([sql]) => /(?:UPDATE|DELETE FROM)\s+(\w+)/.exec(sql)?.[1]);
const ALL = [
  "hourly_checks", "hourly_deleted_checks", "hourly_checks", "out_office_requests", "notifications", "ai_chat_logs",
  "usage_events", "user_activity_days", "sessions",
];
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("lịch dọn dữ liệu", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T10:00:00+07:00"));
    vi.mocked(runInBatches).mockReset().mockResolvedValue(0);
  });
  afterEach(() => {
    globalThis.__dailyJobs?.forEach((timer) => clearInterval(timer));
    globalThis.__dailyJobs = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("dọn ngay khi khởi động rồi mỗi ngày một lần, gọi hai lần cũng chỉ một lịch", async () => {
    startDailyCleanupScheduler();
    startDailyCleanupScheduler();
    await wait(0);
    expect(cleaned()).toEqual(ALL);
    await wait(13 * HOUR);
    expect(cleaned()).toEqual(ALL);
    await wait(HOUR);
    expect(cleaned()).toEqual([...ALL, ...ALL]);
  });

  it("một loại lỗi thì vẫn dọn các loại còn lại, giờ sau dọn lại", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let isBroken = true;
    vi.mocked(runInBatches).mockImplementation(async (sql) => {
      if (isBroken && sql.includes("notifications")) throw new Error("mất kết nối");
      return 0;
    });
    startDailyCleanupScheduler();
    await wait(0);
    expect(cleaned()).toEqual(ALL);
    expect(log.mock.calls).toEqual([["[Daily Cleanup Error] thông báo:", "mất kết nối"]]);
    isBroken = false;
    await wait(HOUR);
    expect(cleaned()).toEqual([...ALL, ...ALL]);
    await wait(HOUR);
    expect(cleaned()).toEqual([...ALL, ...ALL]);
  });
});
