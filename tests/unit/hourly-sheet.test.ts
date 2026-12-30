import { describe, expect, it } from "vitest";
import { hourlyDeductions, hourlyGroupsInSheet, isHourlyTab, type HourlyDeduction } from "@/lib/timesheet/hourly-sheet";
import type { SheetTab } from "@/lib/timesheet/read-tabs";
import type { DayCells } from "@/lib/timesheet/types";
import { workedMonth } from "@/lib/timesheet/work-rules";

const header = (date: string) => ["STT", "Họ tên", date, "Số tiếng bị trừ", "Tổng số lần chấm công"];
const tab = (name: string, lines: string[][], hidden = false): SheetTab => ({
  name, hidden, rows: lines.map((cells, index) => ({ n: index + 1, cells })),
});
const people = [
  { id: "nam", employee_name: "Nguyễn Thái Nam" },
  { id: "hoan", employee_name: "Mai Thị Hoàn" },
  { id: "oanh", employee_name: "Nguyễn Viết Oanh" },
  { id: "an1", employee_name: "Trần An" },
  { id: "an2", employee_name: "Trần An" },
];
const read = (tabs: SheetTab[], month = "2026-12") =>
  Object.fromEntries([...hourlyDeductions(tabs, people, month)].map(([id, days]) => [id, Object.fromEntries([...days].map(([day, { hours }]) => [day, hours]))]));

describe("đọc sheet chấm theo tiếng", () => {
  it("chỉ nhận các sheet của Bảo vệ, Lễ tân, phòng quản lý và sheet kiểm tra chung", () => {
    const names = ["Bảo vệ", "Lễ tân", "PQL", "Tiếng T10", "Check theo tiếng", "Dự án", "Tháng 12.2026", "Bản sao của Check theo tiếng"];
    expect(names.filter(isHourlyTab)).toEqual(["Bảo vệ", "Lễ tân", "PQL", "Tiếng T10", "Check theo tiếng"]);
  });

  it("lấy số tiếng bị trừ theo tên và ngày, đúng tháng", () => {
    const tabs = [
      tab("Bảo vệ", [
        header("30/11/2026"), ["1", "Nguyễn Thái Nam", "Bảo vệ VP", "3"],
        header("01/12/2026"), ["1", "nguyễn thái  nam", "Bảo vệ VP", "0,5"], ["2", "Người Lạ", "Bảo vệ VP", "1"],
        header("02/12/2026"), ["1", "Nguyễn Thái Nam", "Bảo vệ VP", "2"], ["2", "Trần An", "Bảo vệ VP", "1"],
        // Bảng tổng cuối sheet không ghi ngày.
        ["STT", "Họ tên", "Chức vụ", "", "Trừ tiếng", "1"], ["1", "Nguyễn Thái Nam", "Bảo vệ VP", "", "9", "9"],
      ]),
    ];
    expect(read(tabs)).toEqual({ nam: { 1: 0.5, 2: 2 } });
    expect(read(tabs, "2026-11")).toEqual({ nam: { 30: 3 } });
  });

  it("một ngày ở nhiều sheet thì theo sheet của nhóm; bỏ Dự án", () => {
    const tabs = [
      tab("Check theo tiếng", [
        header("01/12/2026"), ["1", "Mai Thị Hoàn", "Lễ Tân", "0"], ["2", "Nguyễn Viết Oanh", "Dự án", "4"],
        header("02/12/2026"), ["1", "Mai Thị Hoàn", "Lễ Tân", "1"],
      ]),
      tab("Lễ tân", [header("01/12/2026"), ["1", "Mai Thị Hoàn", "Lễ Tân", "2"]]),
    ];
    expect(read(tabs)).toEqual({ hoan: { 1: 2, 2: 1 } });
  });

  it("nhận nhóm để lập danh sách chấm trên ứng dụng", () => {
    const lines = [
      header("01/12/2026"), ["1", "Nguyễn Thái Nam", "Bảo vệ VP", "0"], ["2", "Mai Thị Hoàn", "Lễ Tân", "0"],
      ["3", "Nguyễn Viết Oanh", "Quản lý xưởng", "0"], ["4", "Phạm Đình Bắc", "Dịch vụ", "0"],
    ];
    const everyone = [...people, { id: "bac", employee_name: "Phạm Đình Bắc" }];
    expect(Object.fromEntries(hourlyGroupsInSheet([tab("Check theo tiếng", lines)], everyone, "2026-12"))).toEqual({
      nam: "SECURITY", hoan: "RECEPTION", oanh: "MANAGEMENT", bac: "SERVICE",
    });
  });
});

describe("trừ công vì thiếu lần chấm theo tiếng", () => {
  const day = (timeIn: string, timeOut = "", night = ""): DayCells => [timeIn, timeOut, night, ""];
  const month = (section: string, days: DayCells[], hours: number[], personal: Array<[number, number]> = [], source: HourlyDeduction["source"] = "SHEET") =>
    workedMonth({ section, days }, "2026-12", new Set(), {
      deductions: new Map(hours.map((value, index) => [index + 1, { hours: value, source }])),
      outings: new Map([[1, { work: [], personal }]]),
    });

  it("trừ vào giờ công, không trừ tăng ca; ngày cần xem giữ nguyên", () => {
    const worked = month("Bảo Vệ VP", [day("05:16", "22:32"), day("05:16", "22:32"), day("05:16")], [2, 0, 1]);
    expect(worked.days.map((cells) => cells.slice(0, 2))).toEqual([["6", "3"], ["8", "3"], ["", ""]]);
    expect(worked.hourlyDays).toEqual([{ day: 1, hours: 2 }]);
    expect(worked.checkDays).toEqual([3]);
    expect(worked.totals.dayHours).toBe(14);
  });

  it("nửa ngày nghỉ vẫn trừ, không xuống dưới 0", () => {
    const half = day("07:20", "11:40", "1/2P");
    expect(month("Lễ tân", [half, half], [1, 6]).days.map((cells) => cells[0])).toEqual(["3", "0"]);
  });

  it("đã trừ vì ra ngoài việc riêng thì không trừ hai lần", () => {
    const full = [day("07:20", "18:00")];
    const away: Array<[number, number]> = [[540, 600]];
    expect(month("Quản lý", full, [1], away)).toMatchObject({ totals: { dayHours: 7 }, personalDays: [1], hourlyDays: [] });
    expect(month("Quản lý", full, [2], away)).toMatchObject({ totals: { dayHours: 6 }, hourlyDays: [{ day: 1, hours: 1 }] });
  });

  it("số trong sheet đã gồm đi muộn, về sớm thì không trừ lần nữa", () => {
    const hoursOf = (days: DayCells[], sheet: number[]) => month("Quản lý", days, sheet).days.map((cells) => cells[0]);
    // Vào 07:56 luật đã trừ 0,5; Kế toán cũng ghi 0,5 cho lần đi muộn đó.
    expect(hoursOf([day("07:56", "18:01")], [0.5])).toEqual(["7.5"]);
    expect(hoursOf([day("07:56", "18:01")], [2])).toEqual(["6"]);
    // Về lúc 15:03 luật trừ 3 giờ, nhiều hơn số trong sheet.
    expect(hoursOf([day("07:24", "15:03")], [1])).toEqual(["5"]);
  });

  it("giờ thiếu trên ứng dụng đã bỏ phần luật trừ rồi nên cộng dồn với đi muộn", () => {
    const worked = month("Quản lý", [day("09:30", "18:00")], [2], [], "APP");
    expect(worked.days[0][0]).toBe("4");
    expect(worked.hourlyDays).toEqual([{ day: 1, hours: 2 }]);
  });
});
