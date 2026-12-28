import { describe, expect, it } from "vitest";
import { loginUrlFor, safeNextPath } from "@/lib/auth/next-path";
import { addMinutesToTime } from "@/lib/out-office/quick-time";
import { detectUsageDevice, usageEventSchema } from "@/lib/usage/events";

describe("safeNextPath", () => {
  it.each([
    ["/leave/123?tab=mine", "/leave/123?tab=mine"],
    ["/approvals/leave", "/approvals/leave"],
    ["/", "/"],
  ])("giữ đường dẫn trong ứng dụng: %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    "https://evil.example/x",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/x/..//evil.example",
    "javascript:alert(1)",
    "/login?next=/leave",
    "/api/reports/export",
    "leave",
    "",
    null,
    ["/leave"],
    `/${"a".repeat(1001)}`,
  ])("không nhận %j", (input) => {
    expect(safeNextPath(input)).toBe("/");
  });

  it("mã hoá đường dẫn vào link đăng nhập", () => {
    expect(loginUrlFor("/leave?a=1&b=2")).toBe("/login?next=%2Fleave%3Fa%3D1%26b%3D2");
    expect(loginUrlFor("/")).toBe("/login");
    expect(loginUrlFor(null)).toBe("/login");
  });
});

describe("addMinutesToTime", () => {
  it.each([
    ["09:15", 30, "09:45"],
    ["09:45", 60, "10:45"],
    ["23:30", 60, "23:59"],
  ])("%s + %i phút = %s", (time, minutes, expected) => {
    expect(addMinutesToTime(time, minutes)).toBe(expected);
  });
});

describe("số liệu sử dụng", () => {
  it("nhận diện loại máy", () => {
    expect(detectUsageDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 15_8)", true)).toBe("IPHONE_APP");
    expect(detectUsageDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_1)", false)).toBe("IPHONE_WEB");
    expect(detectUsageDevice("Mozilla/5.0 (Linux; Android 14)", false)).toBe("ANDROID_WEB");
    expect(detectUsageDevice("Mozilla/5.0 (Windows NT 10.0)", false)).toBe("COMPUTER");
  });

  it("từ chối mọi trường ngoài danh sách (không lọt dữ liệu cá nhân)", () => {
    const event = { event: "SUBMIT_OK", form: "LEAVE", device: "COMPUTER", durationSeconds: 40 };
    expect(usageEventSchema.safeParse(event).success).toBe(true);
    expect(usageEventSchema.safeParse({ ...event, userId: "x" }).success).toBe(false);
    expect(usageEventSchema.safeParse({ ...event, durationSeconds: -1 }).success).toBe(false);
  });
});
