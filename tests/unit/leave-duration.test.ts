import { describe, expect, it, vi } from "vitest";

// calculator.ts đọc ngày lễ từ DB: thay bằng dữ liệu giả để test không cần PostgreSQL.
vi.mock("@/lib/holidays/queries", () => ({
  getActiveHolidaysInRange: vi.fn(async () => [
    { start_date: "2026-12-31", end_date: "2027-01-01" },
  ]),
}));

import {
  calculateLeaveDuration,
  calculateLeaveDurationsByMonth,
  formatLeavePeriod,
  getLeaveMonthRanges,
  getLegacyLeaveDayPart,
} from "@/lib/leave/day-part";
import {
  calculateLeaveDurationWithHolidays,
  calculateWorkingDays,
  formatDateOnly,
  parseDateOnly,
} from "@/lib/leave/calculator";
import { getActiveHolidaysInRange } from "@/lib/holidays/queries";

// Lịch mẫu: 21/12/2026 là Thứ 2, 27/12/2026 và 03/01/2027 là Chủ nhật.
const NEW_YEAR_HOLIDAY = [{ start_date: "2027-01-01", end_date: "2027-01-01" }];

describe("calculateLeaveDuration (số ngày nghỉ, làm Thứ 2 – Thứ 7)", () => {
  it("tính cả tuần làm việc Thứ 2 → Thứ 7 là 6 ngày", () => {
    expect(calculateLeaveDuration("2026-12-21", "2026-12-26", "MORNING", "AFTERNOON")).toBe(6);
  });

  it("bỏ qua Chủ nhật nằm giữa khoảng nghỉ", () => {
    expect(calculateLeaveDuration("2026-12-26", "2026-12-28", "MORNING", "AFTERNOON")).toBe(2);
  });

  it("nghỉ nửa ngày: chỉ buổi sáng hoặc chỉ buổi chiều = 0,5 ngày", () => {
    expect(calculateLeaveDuration("2026-12-22", "2026-12-22", "MORNING", "MORNING")).toBe(0.5);
    expect(calculateLeaveDuration("2026-12-22", "2026-12-22", "AFTERNOON", "AFTERNOON")).toBe(0.5);
    expect(calculateLeaveDuration("2026-12-22", "2026-12-22", "MORNING", "AFTERNOON")).toBe(1);
  });

  it("trừ nửa ngày đầu (bắt đầu buổi chiều) và nửa ngày cuối (kết thúc buổi sáng)", () => {
    expect(calculateLeaveDuration("2026-12-21", "2026-12-23", "AFTERNOON", "MORNING")).toBe(2);
  });

  it("không trừ nửa ngày khi ngày đầu/cuối không phải ngày làm việc", () => {
    // Bắt đầu Chủ nhật buổi chiều, kết thúc Thứ 2 buổi sáng → chỉ còn 0,5 ngày Thứ 2.
    expect(calculateLeaveDuration("2027-01-03", "2027-01-04", "AFTERNOON", "MORNING")).toBe(0.5);
  });

  it("chỉ chọn Chủ nhật hoặc chỉ ngày lễ → 0 ngày", () => {
    expect(calculateLeaveDuration("2026-12-27", "2026-12-27", "MORNING", "AFTERNOON")).toBe(0);
    expect(
      calculateLeaveDuration("2027-01-01", "2027-01-01", "MORNING", "AFTERNOON", NEW_YEAR_HOLIDAY),
    ).toBe(0);
  });

  it("trừ ngày lễ nhiều ngày nằm trong khoảng nghỉ", () => {
    const holidays = [{ start_date: "2026-12-31", end_date: "2027-01-01" }];
    // 28, 29, 30, (31 lễ), (1 lễ), 2 → 4 ngày.
    expect(calculateLeaveDuration("2026-12-28", "2027-01-02", "MORNING", "AFTERNOON", holidays)).toBe(4);
  });

  it("ngày kết thúc trước ngày bắt đầu → 0", () => {
    expect(calculateLeaveDuration("2026-12-23", "2026-12-22", "MORNING", "AFTERNOON")).toBe(0);
  });
});

describe("getLeaveMonthRanges", () => {
  it("chia khoảng ngày thành từng tháng, đúng ngày cuối tháng", () => {
    expect(getLeaveMonthRanges("2026-11-15", "2027-02-03")).toEqual([
      { month: "2026-11", startDate: "2026-11-01", endDate: "2026-11-30" },
      { month: "2026-12", startDate: "2026-12-01", endDate: "2026-12-31" },
      { month: "2027-01", startDate: "2027-01-01", endDate: "2027-01-31" },
      { month: "2027-02", startDate: "2027-02-01", endDate: "2027-02-28" },
    ]);
  });

  it("tháng 2 năm nhuận có 29 ngày", () => {
    expect(getLeaveMonthRanges("2028-02-10", "2028-02-10")[0].endDate).toBe("2028-02-29");
  });

  it("khoảng ngày ngược → mảng rỗng", () => {
    expect(getLeaveMonthRanges("2026-12-10", "2026-12-01")).toEqual([]);
  });
});

describe("calculateLeaveDurationsByMonth (hạn mức theo tháng)", () => {
  it("tách đơn vắt qua năm mới, giữ đúng nửa ngày ở hai đầu", () => {
    expect(
      calculateLeaveDurationsByMonth("2026-12-30", "2027-01-02", "AFTERNOON", "MORNING"),
    ).toEqual([
      { month: "2026-12", durationDays: 1.5 },
      { month: "2027-01", durationDays: 1.5 },
    ]);
  });

  it("bỏ tháng không còn ngày nghỉ nào sau khi trừ ngày lễ", () => {
    expect(
      calculateLeaveDurationsByMonth("2026-12-27", "2027-01-01", "MORNING", "AFTERNOON", [
        { start_date: "2026-12-28", end_date: "2027-01-01" },
      ]),
    ).toEqual([]);
  });
});

describe("getLegacyLeaveDayPart / formatLeavePeriod", () => {
  it("quy đổi sang cột day_part cũ", () => {
    expect(getLegacyLeaveDayPart("2026-12-22", "2026-12-22", "MORNING", "MORNING")).toBe("MORNING");
    expect(getLegacyLeaveDayPart("2026-12-22", "2026-12-22", "AFTERNOON", "AFTERNOON")).toBe("AFTERNOON");
    expect(getLegacyLeaveDayPart("2026-12-22", "2026-12-22", "MORNING", "AFTERNOON")).toBe("FULL_DAY");
    expect(getLegacyLeaveDayPart("2026-12-22", "2026-12-23", "MORNING", "MORNING")).toBe("FULL_DAY");
  });

  it("mô tả buổi nghỉ bằng tiếng Việt", () => {
    expect(formatLeavePeriod("2026-12-22", "2026-12-22", "MORNING", "MORNING")).toBe("Nghỉ buổi sáng");
    expect(formatLeavePeriod("2026-12-22", "2026-12-22", "MORNING", "AFTERNOON")).toBe("Nghỉ cả ngày");
    expect(formatLeavePeriod("2026-12-22", "2026-12-24", "MORNING", "AFTERNOON")).toBe(
      "Nghỉ cả ngày trong khoảng",
    );
    expect(formatLeavePeriod("2026-12-22", "2026-12-24", "MORNING", "MORNING")).toBe(
      "Ngày cuối nghỉ buổi sáng",
    );
    expect(formatLeavePeriod("2026-12-22", "2026-12-24", "AFTERNOON", "AFTERNOON")).toBe(
      "Ngày đầu nghỉ buổi chiều",
    );
    expect(formatLeavePeriod("2026-12-22", "2026-12-24", "AFTERNOON", "MORNING")).toBe(
      "Ngày đầu nghỉ buổi chiều, ngày cuối nghỉ buổi sáng",
    );
  });
});

describe("calculator.ts", () => {
  it("parseDateOnly / formatDateOnly đi được hai chiều", () => {
    expect(formatDateOnly(parseDateOnly("2026-02-28"))).toBe("2026-02-28");
  });

  it("parseDateOnly từ chối chuỗi sai định dạng", () => {
    expect(() => parseDateOnly("28/02/2026")).toThrow("YYYY-MM-DD");
  });

  it("calculateWorkingDays bỏ Chủ nhật và ngày lễ", () => {
    expect(calculateWorkingDays("2026-12-21", "2027-01-03", NEW_YEAR_HOLIDAY)).toBe(11);
  });

  it("calculateWorkingDays báo lỗi khi ngày kết thúc trước ngày bắt đầu", () => {
    expect(() => calculateWorkingDays("2026-12-23", "2026-12-21")).toThrow();
  });

  it("calculateLeaveDurationWithHolidays lấy ngày lễ trong khoảng nghỉ từ DB", async () => {
    await expect(
      calculateLeaveDurationWithHolidays("2026-12-28", "2027-01-02", "MORNING", "AFTERNOON"),
    ).resolves.toBe(4);
    expect(getActiveHolidaysInRange).toHaveBeenCalledWith("2026-12-28", "2027-01-02");
  });
});
