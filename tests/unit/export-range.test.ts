import { describe, expect, it } from "vitest";
import { getExportRangeError } from "@/lib/reports/export-range";
import { pushRowLimit } from "@/lib/db/row-limit";

describe("getExportRangeError", () => {
  it("bắt buộc đủ hai đầu khoảng ngày, đúng thứ tự", () => {
    expect(getExportRangeError()).toBeTruthy();
    expect(getExportRangeError("2026-01-01")).toBeTruthy();
    expect(getExportRangeError(undefined, "2026-01-01")).toBeTruthy();
    expect(getExportRangeError("2026-02-01", "2026-01-01")).toBeTruthy();
  });

  it("tối đa 366 ngày, tính cả hai đầu", () => {
    expect(getExportRangeError("2026-01-01", "2026-01-01")).toBeNull();
    expect(getExportRangeError("2028-01-01", "2028-12-31")).toBeNull(); // năm nhuận: 366 ngày
    expect(getExportRangeError("2026-01-01", "2027-01-01")).toBeNull(); // 366 ngày
    expect(getExportRangeError("2026-01-01", "2027-01-02")).toContain("366");
  });
});

describe("pushRowLimit", () => {
  it("đánh số tham số tiếp theo các tham số đã có", () => {
    const paged: unknown[] = ["a"];
    expect(pushRowLimit(paged, { limit: 500, offset: -1 })).toBe("LIMIT $2 OFFSET $3");
    expect(paged).toEqual(["a", 101, 0]);
    const capped: unknown[] = ["a"];
    expect(pushRowLimit(capped, { maxRows: 20_001 })).toBe("LIMIT $2");
    expect(capped).toEqual(["a", 20_001]);
    expect(pushRowLimit([], undefined)).toBe("");
  });
});
