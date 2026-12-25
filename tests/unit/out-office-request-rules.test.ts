import { describe, expect, it } from "vitest";
import {
  exceedsHourLimit,
  isFixedTimeFrameValid,
  resolveReasonType,
  resolveReturnTime,
} from "@/lib/out-office/request-rules";

describe("resolveReasonType", () => {
  it("chỉ đơn ra ngoài dùng mục đích gửi lên", () => {
    expect(resolveReasonType("OUTING", "PERSONAL")).toBe("PERSONAL");
    expect(resolveReasonType("OUTING", undefined)).toBeUndefined();
    expect(resolveReasonType("LATE_ARRIVAL", "WORK")).toBe("NOT_APPLICABLE");
    expect(resolveReasonType("EARLY_DEPARTURE", undefined)).toBe("NOT_APPLICABLE");
  });
});

describe("isFixedTimeFrameValid", () => {
  it("đi muộn từ 07:30, về sớm đến 18:00, ra ngoài tự do", () => {
    expect(isFixedTimeFrameValid("LATE_ARRIVAL", "07:30", "09:00")).toBe(true);
    expect(isFixedTimeFrameValid("LATE_ARRIVAL", "08:00", "18:00")).toBe(false);
    expect(isFixedTimeFrameValid("EARLY_DEPARTURE", "16:00", "18:00")).toBe(true);
    expect(isFixedTimeFrameValid("EARLY_DEPARTURE", "07:30", "17:00")).toBe(false);
    expect(isFixedTimeFrameValid("OUTING", "09:00", "10:00")).toBe(true);
  });
});

describe("exceedsHourLimit", () => {
  it("đúng 4 giờ vẫn được; việc công không giới hạn", () => {
    expect(exceedsHourLimit("OUTING", "PERSONAL", 4)).toBe(false);
    expect(exceedsHourLimit("OUTING", "PERSONAL", 4.01)).toBe(true);
    expect(exceedsHourLimit("EARLY_DEPARTURE", "NOT_APPLICABLE", 4.01)).toBe(true);
    expect(exceedsHourLimit("OUTING", "WORK", 8)).toBe(false);
  });
});

describe("resolveReturnTime", () => {
  // 10:00 giờ Việt Nam.
  const now = Date.parse("2026-12-21T03:00:00Z");

  it("bỏ trống hoặc lệch không quá 5 phút → lấy lúc bấm, giữ nguyên ghi chú", () => {
    expect(resolveReturnTime("", "Đã về", now)).toEqual({ returnAt: null, comment: "Đã về" });
    expect(resolveReturnTime("2026-12-21T09:55", null, now)).toEqual({ returnAt: null, comment: null });
    expect(resolveReturnTime("2026-12-21T10:01", null, now)).toEqual({ returnAt: null, comment: null });
  });

  it("lệch quá 5 phút → cần lý do, tính theo giờ Việt Nam", () => {
    expect(resolveReturnTime("2026-12-21T09:54", null, now)).toHaveProperty("error");
    expect(resolveReturnTime("2026-12-21T09:54", "Quên bấm", now)).toEqual({
      returnAt: new Date("2026-12-21T02:54:00Z"),
      comment: "Giờ về được ghi nhận lúc 2026-12-21 09:54. Lý do: Quên bấm",
    });
  });

  it("chặn sai dạng và giờ tương lai", () => {
    expect(resolveReturnTime("10:00", null, now)).toEqual({ error: "Giờ về không hợp lệ." });
    expect(resolveReturnTime("2026-13-45T10:00", null, now)).toEqual({ error: "Giờ về không hợp lệ." });
    expect(resolveReturnTime("2026-12-21T10:02", "x", now)).toEqual({
      error: "Giờ về không được muộn hơn thời điểm hiện tại.",
    });
  });
});
