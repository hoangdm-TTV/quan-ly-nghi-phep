import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { poolQuery } = vi.hoisted(() => ({ poolQuery: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/pool", () => ({ pool: { query: poolQuery } }));
vi.mock("@/lib/notifications/web-push-service", () => ({ sendPushToUsers: vi.fn() }));
vi.mock("@/lib/notifications/in-app", () => ({
  createInAppNotificationsBatch: async () => undefined,
}));
vi.mock("@/lib/auth/session", () => ({ cleanupExpiredSessions: async () => undefined }));

import { GET } from "@/app/api/notifications/reminders/route";

const SECRET = "bi-mat-cron-123";
const call = (authorization?: string) =>
  GET(
    new NextRequest("http://localhost/api/notifications/reminders", {
      headers: authorization ? { authorization } : {},
    }),
  );

describe("cron nhắc đơn: kiểm tra CRON_SECRET", () => {
  beforeEach(() => {
    poolQuery.mockReset().mockResolvedValue({ rows: [] });
    vi.stubEnv("CRON_SECRET", SECRET);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("đúng secret thì chạy", async () => {
    expect((await call(`Bearer ${SECRET}`)).status).toBe(200);
  });

  it.each([
    ["thiếu header", undefined],
    ["sai, cùng độ dài", "Bearer bi-mat-cron-124"],
    ["sai, khác độ dài", "Bearer x"],
  ])("%s thì trả 401, không đụng database", async (_name, header) => {
    expect((await call(header)).status).toBe(401);
    expect(poolQuery).not.toHaveBeenCalled();
  });

  it("chưa cấu hình secret thì luôn từ chối", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer x")).status).toBe(401);
  });
});
