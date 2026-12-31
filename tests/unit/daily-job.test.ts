/** Việc chạy mỗi ngày một lần trong khung giờ, và lịch nhắc đơn dùng nó. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/pool", () => ({ query: vi.fn(), pool: { query: vi.fn() } }));
vi.mock("@/lib/notifications/reminders", () => ({ getReminderCandidates: vi.fn(async () => []) }));
vi.mock("@/lib/notifications/reminder-settings/store", () => ({ getReminderSettings: vi.fn() }));
vi.mock("@/lib/notifications/web-push-service", () => ({ sendPushToUsers: vi.fn() }));

import { startDailyJob } from "@/lib/maintenance/daily-job";
import { getReminderCandidates } from "@/lib/notifications/reminders";
import { defaultReminderSettings } from "@/lib/notifications/reminder-settings/rules";
import { getReminderSettings } from "@/lib/notifications/reminder-settings/store";
import { startReminderScheduler } from "@/lib/notifications/send-reminders";

const HOUR = 60 * 60_000;
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const startAt = (time: string) => vi.setSystemTime(new Date(`${time}+07:00`));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  globalThis.__dailyJobs?.forEach((timer) => clearInterval(timer));
  globalThis.__dailyJobs = undefined;
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("startDailyJob", () => {
  const window = { from: 8, until: 18 };

  it("chưa tới giờ thì chờ, trong khung giờ chạy một lần, hôm sau chạy tiếp", async () => {
    startAt("2026-12-31T06:30:00");
    const run = vi.fn(async () => true);
    startDailyJob("việc", window, run);
    startDailyJob("việc", window, run);
    await wait(HOUR);
    expect(run).not.toHaveBeenCalled();
    await wait(HOUR);
    expect(run.mock.calls).toEqual([["2026-12-31"]]);
    await wait(23 * HOUR);
    expect(run).toHaveBeenCalledTimes(1);
    await wait(HOUR);
    expect(run.mock.calls).toEqual([["2026-12-31"], ["2027-01-01"]]);
  });

  it("khởi động giữa khung giờ thì chạy ngay, hết khung giờ thì để hôm sau", async () => {
    const run = vi.fn(async () => true);
    startAt("2026-12-31T17:59:00");
    startDailyJob("chiều", window, run);
    await wait(0);
    expect(run).toHaveBeenCalledTimes(1);
    startAt("2026-12-31T18:00:00");
    const late = vi.fn(async () => true);
    startDailyJob("tối", window, late);
    await wait(13 * HOUR);
    expect(late).not.toHaveBeenCalled();
    await wait(HOUR);
    expect(late.mock.calls).toEqual([["2027-01-01"]]);
  });

  it("lỗi hoặc chưa xong thì giờ sau chạy lại, xong thì thôi", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    startAt("2026-12-31T09:00:00");
    const run = vi.fn(async () => true).mockRejectedValueOnce(new Error("mất kết nối")).mockResolvedValueOnce(false);
    startDailyJob("việc", window, run);
    await wait(0);
    expect(log.mock.calls).toEqual([["[Daily Job Error] việc:", "mất kết nối"]]);
    await wait(5 * HOUR);
    expect(run).toHaveBeenCalledTimes(3);
  });
});

describe("lịch nhắc đơn", () => {
  const MINUTE = 60_000;
  const setTo = (enabled: boolean, hour: number) =>
    vi.mocked(getReminderSettings).mockResolvedValue({ enabled, hour, updatedAt: null, updatedByName: null });
  const remindedDays = () => vi.mocked(getReminderCandidates).mock.calls.map(([day]) => day);

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.mocked(getReminderCandidates).mockReset().mockResolvedValue([]);
    vi.mocked(getReminderSettings).mockReset();
    vi.stubEnv("REMINDER_HOUR", "8");
  });

  it.each([
    ["8", true, 8], ["0", true, 0], ["17", true, 17], [" 9 ", true, 9],
    ["18", false, 8], ["-1", false, 8], ["8.5", false, 8], ["off", false, 8], ["", false, 8],
  ])("chưa lưu trên web, REMINDER_HOUR = %j → bật %j, %j giờ", (value, enabled, hour) => {
    expect(defaultReminderSettings(value)).toEqual({ enabled, hour });
  });

  it.each(["", "  ", undefined])("REMINDER_HOUR = %j thì không nhắc ai, dù trên web đang bật", async (value) => {
    startAt("2026-12-31T09:00:00");
    vi.stubEnv("REMINDER_HOUR", value);
    setTo(true, 8);
    startReminderScheduler();
    await wait(24 * HOUR);
    expect(remindedDays()).toEqual([]);
    expect(globalThis.__dailyJobs).toBeUndefined();
  });

  it("nhắc trong 5 phút đầu của giờ đã chọn, mỗi ngày một lần", async () => {
    startAt("2026-12-31T00:22:00");
    setTo(true, 8);
    startReminderScheduler();
    await wait(7 * HOUR + 37 * MINUTE);
    expect(remindedDays()).toEqual([]);
    await wait(6 * MINUTE);
    expect(remindedDays()).toEqual(["2026-12-31"]);
    await wait(23 * HOUR);
    expect(remindedDays()).toEqual(["2026-12-31"]);
    await wait(HOUR);
    expect(remindedDays()).toEqual(["2026-12-31", "2027-01-01"]);
  });

  it("đổi giờ, bật, tắt có hiệu lực ngay, kể cả khi REMINDER_HOUR=off", async () => {
    startAt("2026-12-31T09:00:00");
    vi.stubEnv("REMINDER_HOUR", "off");
    setTo(false, 8);
    startReminderScheduler();
    await wait(HOUR);
    setTo(true, 11);
    await wait(30 * MINUTE);
    expect(remindedDays()).toEqual([]);
    setTo(true, 10);
    await wait(5 * MINUTE);
    expect(remindedDays()).toEqual(["2026-12-31"]);
    setTo(false, 10);
    await wait(24 * HOUR);
    expect(remindedDays()).toEqual(["2026-12-31"]);
  });

  it("bật sau 18 giờ thì để hôm sau", async () => {
    startAt("2026-12-31T18:01:00");
    setTo(true, 8);
    startReminderScheduler();
    await wait(5 * HOUR);
    expect(remindedDays()).toEqual([]);
    await wait(10 * HOUR);
    expect(remindedDays()).toEqual(["2027-01-01"]);
  });

  it("không đọc được cài đặt thì không nhắc, đọc lại được thì nhắc", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    startAt("2026-12-31T09:00:00");
    setTo(true, 8);
    vi.mocked(getReminderSettings).mockRejectedValueOnce(new Error("mất kết nối"));
    startReminderScheduler();
    await wait(0);
    expect(remindedDays()).toEqual([]);
    expect(log).toHaveBeenCalledTimes(1);
    await wait(5 * MINUTE);
    expect(remindedDays()).toEqual(["2026-12-31"]);
  });
});
