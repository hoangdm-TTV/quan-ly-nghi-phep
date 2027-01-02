import { describe, expect, it } from "vitest";
import { calculatePayslip } from "@/lib/payroll/calculator";
import { positionGroups, positionKey } from "@/lib/payroll/positions";
import { DEFAULT_RATES, resolveSettings, type PayrollSettings } from "@/lib/payroll/settings";
import { START_MONTH, rangeLabel, selectableMonths, versionAt } from "@/lib/payroll/versions";
import { holidayDays, sumHours } from "@/lib/timesheet/check";
import { monthlyHoursOff } from "@/lib/timesheet/diligence";
import type { DayCells } from "@/lib/timesheet/types";

const SETTINGS: PayrollSettings = {
  baseSalary: 8_000_000, responsibilityAllowance: 5_000_000, travelPerDay: 30_000,
  mealPerDay: 30_000, overtimeMealPerDay: 20_000, insuranceSalary: 6_000_000,
};
/** "8/2.5" = 8 giờ hành chính, 2,5 giờ tăng ca; "-" là ô trống. */
const daysOf = (text: string) =>
  text.split(" ").map((cell): DayCells => {
    const [day = "", overtime = ""] = cell === "-" ? [] : cell.split("/");
    return [day, overtime, "", ""];
  });
function payslipOf(text: string, month: string, rates = DEFAULT_RATES) {
  const days = daysOf(text);
  const sum = sumHours({ days }, month, holidayDays([{ days }]));
  const [hoursOff] = monthlyHoursOff([{ days }], month);
  return calculatePayslip({ days, hoursOff, totals: { ...sum, workDays: sum.dayHours / 8 } }, SETTINGS, rates, month);
}
const amounts = (lines: Array<{ label: string; amount: number }>) =>
  Object.fromEntries(lines.filter((line) => line.amount).map((line) => [line.label, Math.round(line.amount)]));

/** Phiếu lương thật tháng 10/2026 dùng làm mẫu. */
const OCTOBER =
  "8/2.5 8/2 P - 8/2.5 8/2.5 8/1.5 8/2.5 8/2.5 8/2 - 8/2.5 8/2.5 8/2.5 8/2 8/2.5 8 - 6.5 8 8/2.5 8/1 8/2.5 8/1 6.5 " +
  "8/2.5 8/2.5 8/2.5 7/2.5 8/2.5 8/1";

describe("calculatePayslip", () => {
  it("ra đúng từng khoản của phiếu mẫu tháng 10/2026", () => {
    const slip = payslipOf(OCTOBER, "2026-10");
    expect(slip.standardDays).toBe(27);
    expect(amounts(slip.salary)).toEqual({ "Hành chính ngày": 7_611_111, "Tăng ca ngày": 2_805_556, "Chủ nhật ngày": 481_481 });
    expect(slip.salary.map((line) => Math.round(line.rate!))).toEqual([37_037, 48_148, 55_556, 66_667, 74_074, 85_185, 111_111, 0, 37_037]);
    expect(amounts(slip.allowances)).toEqual({
      "Xăng xe": 795_000, "Tiền ăn ngày làm": 810_000, "Tiền ăn ngày có tăng ca": 460_000, "PC trách nhiệm": 4_756_944,
    });
    expect(amounts(slip.deductions)).toEqual({ "Trừ tiền ăn": 1_270_000, "BHXH (10,5%)": 630_000, "Công đoàn (2%)": 120_000 });
    expect([slip.salaryTotal, slip.allowanceTotal, slip.gross, slip.deductionTotal].map(Math.round)).toEqual([
      10_898_148, 6_821_944, 17_720_093, 2_020_000,
    ]);
    expect(slip.net).toBe(15_700_100);
  });

  it("đủ công, có ngày lễ: nhận đủ lương cơ bản và chuyên cần", () => {
    // Tháng 11/2026: Chủ nhật 1, 8, 15, 22, 29; nghỉ lễ ngày 24.
    const text = Array.from({ length: 30 }, (_, index) => ((index + 1) % 7 === 1 ? "-" : index + 1 === 24 ? "NL" : "8")).join(" ");
    const slip = payslipOf(text, "2026-11");
    expect(slip.standardDays).toBe(25);
    expect(Math.round(slip.salaryTotal)).toBe(8_000_000);
    expect(amounts(slip.salary)["Nghỉ lễ hưởng lương"]).toBe(320_000);
    expect(amounts(slip.allowances)["Chuyên cần"]).toBe(500_000);
  });

  it("đếm ngày thử việc để cảnh báo", () => {
    expect(payslipOf(OCTOBER.replace("8/2.5", "8/TV"), "2026-10").probationDays).toBe(1);
  });

  it("theo hệ số đã sửa", () => {
    const rates = { ...DEFAULT_RATES, overtime: 2, insurancePercent: 8, unionPercent: 1 };
    const slip = payslipOf(OCTOBER, "2026-10", rates);
    expect(amounts(slip.salary)["Tăng ca ngày"]).toBe(3_740_741);
    expect(amounts(slip.deductions)).toEqual({ "Trừ tiền ăn": 1_270_000, "BHXH (8%)": 480_000, "Công đoàn (1%)": 60_000 });
  });
});

describe("resolveSettings", () => {
  const blank = {
    baseSalary: null, responsibilityAllowance: null, travelPerDay: null, mealPerDay: null, overtimeMealPerDay: null, insuranceSalary: null,
  };
  it("khoản để trống theo mức chung, số 0 vẫn là mức riêng", () => {
    expect(resolveSettings([undefined, SETTINGS])).toEqual(SETTINGS);
    expect(resolveSettings([{ ...blank, baseSalary: 9_000_000, travelPerDay: 0 }, SETTINGS])).toEqual({
      ...SETTINGS, baseSalary: 9_000_000, travelPerDay: 0,
    });
  });
  it("người trước, chức vụ sau, phòng cuối cùng, xét từng khoản", () => {
    const own = { ...blank, baseSalary: 9_000_000 };
    const position = { ...blank, baseSalary: 7_000_000, mealPerDay: 25_000 };
    expect(resolveSettings([own, position, SETTINGS])).toEqual({ ...SETTINGS, baseSalary: 9_000_000, mealPerDay: 25_000 });
    expect(resolveSettings([undefined, position, SETTINGS])).toEqual({ ...SETTINGS, baseSalary: 7_000_000, mealPerDay: 25_000 });
  });
  it("thiếu khoản nào ở mọi mức thì chưa tính", () => {
    expect(resolveSettings([undefined, null])).toBeNull();
    expect(resolveSettings([{ ...blank, baseSalary: 9_000_000 }, null])).toBeNull();
    expect(resolveSettings([SETTINGS, null])).toEqual(SETTINGS);
  });
});

describe("mức lương theo tháng áp dụng", () => {
  const versions = [
    { from: "2027-01", values: "mới" },
    { from: "2026-10", values: "giữa" },
    { from: START_MONTH, values: "đầu" },
  ];
  it("mỗi tháng lấy bản gần nhất từ tháng đó trở về trước", () => {
    const at = (month: string) => versionAt(versions, month)?.values;
    expect(["2026-08", "2026-09", "2026-10", "2026-12", "2027-01", "2027-05"].map(at)).toEqual(["đầu", "đầu", "giữa", "giữa", "mới", "mới"]);
    expect(versionAt(versions.slice(0, 2), "2026-09")).toBeNull();
  });
  it("ghi rõ khoảng tháng", () => {
    expect(rangeLabel(START_MONTH, "2027-01")).toBe("Từ đầu đến hết tháng 12/2026");
    expect(rangeLabel("2027-01", null)).toBe("Từ tháng 1/2027 trở đi");
  });
  it("chọn được từ tháng cũ nhất tới 3 tháng sau", () => {
    expect(selectableMonths(["2026-12", "2026-10"], "2026-12")).toEqual(["2027-03", "2027-02", "2027-01", "2026-12", "2026-11", "2026-10"]);
    expect(selectableMonths([], "2026-12").at(-1)).toBe("2026-12");
  });
});

describe("chia theo chức vụ", () => {
  it("không phân biệt hoa thường, khoảng trắng thừa, kiểu gõ dấu", () => {
    expect(positionKey(" Bảo  Vệ VP")).toBe(positionKey("bảo vệ vp".normalize("NFD")));
    expect(positionKey(null)).toBe("");
  });
  it("gộp, đếm và xếp theo tên; giữ chức vụ có mức lương mà tháng này không có ai", () => {
    const people = ["Tạp vụ", "", "Lái xe", "lái xe"].map((position) => ({ position }));
    expect(positionGroups(people, ["lễ tân", "lái xe"]).map(({ label, count }) => [label, count])).toEqual([
      ["Lái xe", 2], ["Lễ tân", 0], ["Tạp vụ", 1], ["Chưa có chức vụ", 1],
    ]);
  });
});
