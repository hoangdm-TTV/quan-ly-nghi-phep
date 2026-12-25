import { describe, expect, it } from "vitest";
import {
  getInsufficientBalance,
  getLeavePeriodError,
  getLeaveYear,
  hasOverlappingLeave,
  isLeaveDurationAllowed,
  type LeavePeriodInput,
} from "@/lib/leave/request-rules";

// 21/12/2026 là Thứ 2, 27/12/2026 là Chủ nhật.
const NOW = new Date("2026-12-21T03:00:00Z");
const period = (
  startDate: string,
  endDate = startDate,
  startDayPart: LeavePeriodInput["startDayPart"] = "MORNING",
  endDayPart: LeavePeriodInput["endDayPart"] = "AFTERNOON",
): LeavePeriodInput => ({ startDate, endDate, startDayPart, endDayPart });

describe("getLeavePeriodError", () => {
  it("nhận khoảng ngày hợp lệ, kể cả năm trước và năm sau", () => {
    expect(getLeavePeriodError(period("2026-12-22", "2026-12-24"), NOW)).toBeNull();
    expect(getLeavePeriodError(period("2025-01-01"), NOW)).toBeNull();
    expect(getLeavePeriodError(period("2027-12-31"), NOW)).toBeNull();
  });

  it("chặn ngày kết thúc trước ngày bắt đầu", () => {
    expect(getLeavePeriodError(period("2026-12-24", "2026-12-22"), NOW)).toBe(
      "Ngày kết thúc không được trước ngày bắt đầu.",
    );
  });

  it("chặn ngoài khoảng năm trước → năm sau", () => {
    const message = "Chỉ tạo đơn nghỉ trong khoảng năm 2025–2027.";
    expect(getLeavePeriodError(period("2024-12-31", "2025-01-02"), NOW)).toBe(message);
    expect(getLeavePeriodError(period("0001-01-01", "9999-12-31"), NOW)).toBe(message);
  });

  it("tính năm hiện tại theo giờ Việt Nam", () => {
    const newYearInVietnam = new Date("2026-12-31T17:30:00Z");
    expect(getLeavePeriodError(period("2028-01-03"), newYearInVietnam)).toBeNull();
    expect(getLeavePeriodError(period("2025-12-31"), newYearInVietnam)).toContain("2026–2028");
  });

  it("tối đa 366 ngày", () => {
    expect(getLeavePeriodError(period("2026-01-01", "2027-01-01"), NOW)).toBeNull();
    expect(getLeavePeriodError(period("2026-01-01", "2027-01-02"), NOW)).toBe("Một đơn nghỉ tối đa 366 ngày.");
  });

  it("chặn chiều → sáng trong cùng ngày, trừ Chủ nhật và đơn nhiều ngày", () => {
    expect(getLeavePeriodError(period("2026-12-22", "2026-12-22", "AFTERNOON", "MORNING"), NOW)).toBe(
      "Buổi kết thúc không thể trước buổi bắt đầu trong cùng ngày.",
    );
    expect(getLeavePeriodError(period("2026-12-27", "2026-12-27", "AFTERNOON", "MORNING"), NOW)).toBeNull();
    expect(getLeavePeriodError(period("2026-12-22", "2026-12-23", "AFTERNOON", "MORNING"), NOW)).toBeNull();
  });
});

describe("isLeaveDurationAllowed", () => {
  it("có ngày làm việc thì được; 0 ngày chỉ được khi nghỉ đúng một Chủ nhật", () => {
    expect(isLeaveDurationAllowed(period("2026-12-22"), 0.5)).toBe(true);
    expect(isLeaveDurationAllowed(period("2026-12-27"), 0)).toBe(true);
    // Ngày lễ rơi vào ngày thường, hoặc khoảng nhiều ngày toàn lễ/Chủ nhật.
    expect(isLeaveDurationAllowed(period("2026-12-22"), 0)).toBe(false);
    expect(isLeaveDurationAllowed(period("2026-12-27", "2026-12-28"), 0)).toBe(false);
    expect(isLeaveDurationAllowed(period("2026-12-27"), -0.5)).toBe(false);
  });
});

describe("hasOverlappingLeave", () => {
  const existing = [{ start_date: "2026-12-22", end_date: "2026-12-24" }];

  it.each([
    ["trùng ngày đầu", "2026-12-20", "2026-12-22", true],
    ["trùng ngày cuối", "2026-12-24", "2026-12-26", true],
    ["nằm trong", "2026-12-23", "2026-12-23", true],
    ["bao trùm", "2026-12-20", "2026-12-30", true],
    ["ngay trước", "2026-12-20", "2026-12-21", false],
    ["ngay sau", "2026-12-25", "2026-12-26", false],
  ])("%s", (_name, start, end, expected) => {
    expect(hasOverlappingLeave(existing, period(start, end))).toBe(expected);
  });

  it("chưa có đơn nào thì không trùng", () => {
    expect(hasOverlappingLeave([], period("2026-12-22"))).toBe(false);
  });
});

describe("getInsufficientBalance", () => {
  const balance = { entitled_days: 12, used_days: 9, pending_days: 1.5 };

  it("vừa đủ thì được, thiếu nửa ngày thì báo số ngày còn lại", () => {
    expect(getInsufficientBalance(balance, 1.5)).toBeNull();
    expect(getInsufficientBalance(balance, 2)).toEqual({ remainingDays: 1.5 });
  });

  it("đã dùng quá hạn mức thì còn 0, không hiện số âm", () => {
    expect(getInsufficientBalance({ ...balance, used_days: 13 }, 1)).toEqual({ remainingDays: 0 });
    expect(getInsufficientBalance({ ...balance, used_days: 13 }, 0)).toEqual({ remainingDays: 0 });
  });

  it("chưa khai hạn mức thì không giới hạn", () => {
    expect(getInsufficientBalance(undefined, 30)).toBeNull();
  });
});

it("getLeaveYear lấy theo ngày bắt đầu", () => {
  expect(getLeaveYear("2026-12-31")).toBe(2026);
});
