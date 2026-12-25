import { beforeEach, describe, expect, it, vi } from "vitest";

const { dbQuery, sendNotification, afterTasks, state } = vi.hoisted(() => ({
  dbQuery: vi.fn(),
  sendNotification: vi.fn(),
  afterTasks: [] as Array<() => Promise<void>>,
  state: { afterThrows: false },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/pool", () => ({ query: dbQuery }));
vi.mock("web-push", () => ({ default: { setVapidDetails: vi.fn(), sendNotification } }));
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => {
    if (state.afterThrows) throw new Error("ngoài request");
    afterTasks.push(task);
  },
}));

import { createECDH } from "node:crypto";
import { notify, settleNotifications } from "@/lib/notifications/notify";

const inAppInserts = () =>
  dbQuery.mock.calls.filter(([sql]) => String(sql).includes("INSERT INTO notifications"));

let inAppFails = false;

beforeEach(() => {
  const curve = createECDH("prime256v1");
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", curve.generateKeys("base64url"));
  vi.stubEnv("VAPID_PRIVATE_KEY", curve.getPrivateKey("base64url"));
  afterTasks.length = 0;
  state.afterThrows = false;
  inAppFails = false;
  sendNotification.mockReset().mockResolvedValue(undefined);
  dbQuery.mockReset().mockImplementation(async (sql: string) => {
    if (sql.includes("INSERT INTO notifications") && inAppFails) throw new Error("DB lỗi");
    if (sql.includes("FROM leave_requests")) return { rows: [{ id: "don-1", employee_id: "nv" }] };
    if (sql.includes("FROM push_subscriptions"))
      return {
        rows: [{ id: "s1", subscription: { endpoint: "https://fcm.googleapis.com/x" } }],
      };
    return { rows: [] };
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("gửi thông báo sau commit", () => {
  it("ghi in-app trước khi trả về, web-push chỉ chạy trong after()", async () => {
    await notify("REQUESTER_COMPLETED", "LEAVE", "don-1");
    expect(inAppInserts()).toHaveLength(1);
    expect(sendNotification).not.toHaveBeenCalled();

    await Promise.all(afterTasks.map((task) => task()));
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it("web-push lỗi: có log, không ném lỗi, in-app vẫn ghi", async () => {
    sendNotification.mockRejectedValue(Object.assign(new Error("x"), { statusCode: 500 }));
    await notify("REQUESTER_REJECTED", "LEAVE", "don-1");
    await expect(afterTasks[0]()).resolves.toBeUndefined();
    expect(inAppInserts()).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledWith(
      "[Push Dispatch]",
      expect.objectContaining({ url: "/leave/don-1", failureStatus: 500 }),
    );
  });

  it("khoá VAPID sai: lỗi được log trong after()", async () => {
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "sai");
    await notify("REQUESTER_REJECTED", "LEAVE", "don-1");
    await expect(afterTasks[0]()).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledWith(
      "[Push Dispatch Error]",
      expect.anything(),
      expect.any(Error),
    );
  });

  it("ghi in-app lỗi: không ném lỗi, web-push vẫn gửi", async () => {
    inAppFails = true;
    await expect(notify("REQUESTER_COMPLETED", "LEAVE", "don-1")).resolves.toBeUndefined();
    await afterTasks[0]();
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it("không đăng ký được after(): in-app vẫn ghi", async () => {
    state.afterThrows = true;
    await expect(notify("REQUESTER_COMPLETED", "LEAVE", "don-1")).resolves.toBeUndefined();
    expect(inAppInserts()).toHaveLength(1);
  });

  it("settleNotifications: một phần lỗi thì log đúng tên phần, phần khác vẫn xong", async () => {
    let done = false;
    await settleNotifications("don-1", {
      approvers: Promise.reject(new Error("hỏng")),
      directors: Promise.resolve().then(() => {
        done = true;
      }),
    });
    expect(done).toBe(true);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(
      "[Notification Error]",
      { requestId: "don-1", part: "approvers" },
      expect.any(Error),
    );
  });
});
