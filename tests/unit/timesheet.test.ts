import { describe, expect, it } from "vitest";
import { hasAttendance } from "@/lib/timesheet/cells";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import { monthlyHoursOff } from "@/lib/timesheet/diligence";
import { filterCompanyRows, orgOptions, sectionOptions } from "@/lib/timesheet/company-filter";
import { checkRows, matchAccounts, type ApprovedLeave } from "@/lib/timesheet/check";
import { parseTimesheetWorkbook } from "@/lib/timesheet/parse-workbook";
import { validMonth } from "@/lib/timesheet/month";
import type { DayCells } from "@/lib/timesheet/types";
import { timesheetFile, type SheetPerson } from "./timesheet-workbook";

const MONTH = "2026-11";
const parse = (people: SheetPerson[], options = {}) => parseTimesheetWorkbook(timesheetFile(people, options), MONTH);
const totals = (...values: number[]) => [...values, ...Array(9 - values.length).fill(0)];

describe("đọc file bảng công", () => {
  it("đọc số giờ, ký hiệu, giờ chấm và các cột tổng", () => {
    const sheet = parse([
      { code: "nv001", name: "Nguyễn  Văn A", days: { 2: [8, 1.5], 3: ["P"], 4: [7.3 / 24, null, 8, 2] }, totals: [2, 8, 1.5, 8, 2, 0, 0, 11, 3] },
      { name: "Chưa Có Mã", totals: totals(1, 8) },
    ], { extraSheets: ["Lương", "Tháng 10.2026"] });

    expect(sheet).toMatchObject({ sheetName: "Tháng 11.2026", hasTotals: true });
    expect(sheet.rows).toHaveLength(2);
    const [row, noCode] = sheet.rows;
    expect(row).toMatchObject({ employeeCode: "NV001", employeeName: "Nguyễn Văn A", section: "Dịch vụ" });
    expect(row.days).toHaveLength(30);
    expect(row.days.slice(1, 4)).toEqual([["8", "1.5", "", ""], ["P", "", "", ""], ["07:18", "", "8", "2"]]);
    // Cột "Lễ ngày" đầu tiên là giờ làm ngày lễ; cột trùng tên phía sau (8) không được đè lên.
    expect(row.totals).toMatchObject({ workDays: 2, dayOvertime: 1.5, sundayNight: 0, holidayDay: 11, holidayNight: 3 });
    expect(noCode.employeeCode).toBeNull();
  });

  it("file mới có giờ vào/ra → không có tổng, dù vài dòng đã có số", () => {
    const sheet = parse([
      { code: "NV1", name: "A" }, { code: "NV2", name: "B" }, { code: "NV3", name: "C", totals: totals(1, 8) },
    ]);
    expect(sheet.hasTotals).toBe(false);
    expect(sheet.rows.every((row) => row.totals === null)).toBe(true);
  });

  it("từ chối khi hàng thứ không khớp lịch của tháng", () => {
    expect(() => parse([{ code: "NV1", name: "A" }], { firstWeekday: 2 })).toThrow(/Ngày 1 trong file ghi "T3"/);
  });

  it("từ chối khi không có sheet của tháng, hoặc không phải file Excel", () => {
    expect(() => parse([{ code: "NV1", name: "A" }], { sheetName: "Tháng 12.2026", extraSheets: ["Khác"] }))
      .toThrow(/Không tìm thấy sheet "Tháng 11.2026"/);
    expect(() => parseTimesheetWorkbook(Buffer.from([1, 2, 3]), MONTH)).toThrow();
  });

  it("validMonth chỉ nhận YYYY-MM có thật", () => {
    expect(["2026-11", "2026-13", "2026-1", "", null].map(validMonth)).toEqual(["2026-11", ...Array(4).fill(undefined)]);
  });
});

describe("gắn tài khoản", () => {
  const accounts = [
    { id: "a", employee_code: "NV001", full_name: "Nguyễn Văn A" },
    { id: "b", employee_code: "NV002", full_name: "Trần Thị B" },
  ];
  const match = (people: SheetPerson[]) => {
    const { rows, issues } = matchAccounts(parse(people).rows, accounts);
    return { ids: rows.map((row) => row.userId), kinds: issues.map((issue) => issue.kind) };
  };

  it("khớp mã và tên, bỏ qua số phân biệt người trùng tên", () => {
    expect(match([{ code: "NV001", name: "Nguyễn Văn A 85" }])).toEqual({ ids: ["a"], kinds: [] });
  });
  it("hai mã bị đổi cho nhau → không gắn cho ai", () => {
    expect(match([{ code: "NV001", name: "Trần Thị B" }, { code: "NV002", name: "Nguyễn Văn A" }]))
      .toEqual({ ids: [null, null], kinds: ["NAME_MISMATCH", "NAME_MISMATCH"] });
  });
  it("mã lặp, thiếu mã, chưa có tài khoản → không gắn", () => {
    expect(match([
      { code: "NV001", name: "Nguyễn Văn A" }, { code: "NV001", name: "Nguyễn Văn A" },
      { name: "Trần Thị B" }, { code: "NV999", name: "Người Mới" },
    ])).toEqual({ ids: [null, null, null, null], kinds: ["DUPLICATE_CODE", "DUPLICATE_CODE", "NO_CODE", "NO_ACCOUNT"] });
  });
});

describe("đối chiếu", () => {
  const leave = (start: string, end = start, parts: Partial<ApprovedLeave> = {}): ApprovedLeave => ({
    employee_id: "a", start_date: start, end_date: end, start_day_part: "MORNING", end_day_part: "AFTERNOON", ...parts,
  });
  const check = (person: Omit<SheetPerson, "name">, leaves: ApprovedLeave[] = []) => {
    const sheet = parse([{ code: "NV001", name: "A", ...person }]);
    return checkRows(sheet, sheet.rows.map((row) => ({ ...row, userId: "a" })), MONTH, leaves)
      .map((issue) => `${issue.kind}: ${issue.message}`);
  };

  it("Chủ nhật (1/11) và ngày lễ (NL) tính riêng, tổng đúng thì không báo", () => {
    const days = { 1: [8, 2], 2: [8, 3], 3: [null, null, 8, 1], 24: ["NL", 8, null, 3] };
    expect(check({ days, totals: [2, 8, 3, 8, 1, 10, 0, 8, 3] })).toEqual([]);
  });
  it("báo tổng lệch, giờ chấm sót và ký hiệu lạ", () => {
    const result = check({ days: { 2: [8], 3: [0.3], 4: ["?"] }, totals: totals(1, 16) });
    expect(result).toHaveLength(3);
    expect(result.join()).toMatch(/"\?" ngày 4.*ngày 3.*Ca ngày: file ghi 16, cộng từng ngày được 8/);
  });
  it("ghi P phải có đơn đã duyệt; KP hoặc đủ công mà có đơn thì báo", () => {
    const days = { 3: ["P"], 4: ["P"], 5: ["KP"], 6: [8], 9: [8] };
    const result = check({ days, totals: totals(2, 16) }, [
      leave("2026-11-03"), leave("2026-11-05", "2026-11-06"),
      leave("2026-11-09", "2026-11-09", { end_day_part: "MORNING" }),
    ]);
    expect(result).toEqual([
      "LEAVE_MISMATCH: Ghi nghỉ phép nhưng không có đơn đã duyệt: ngày 4.",
      "LEAVE_MISMATCH: Ghi không phép nhưng có đơn đã duyệt: ngày 5.",
      "LEAVE_MISMATCH: Có đơn nghỉ cả ngày đã duyệt nhưng vẫn ghi đủ công: ngày 6.",
    ]);
  });
});

describe("ngày có chấm công", () => {
  it.each([
    [["05:32", "22:15", "", ""], true],
    [["", "", "19:00", "07:00"], true],
    [["8", "", "", ""], true],
    [["05:32", "", "1/2P", ""], true],
    [["P", "", "", ""], false],
    [["TS", "", "", ""], false],
    [["", "", "", ""], false],
  ] as const)("%j → %s", (cells, expected) => {
    expect(hasAttendance([...cells])).toBe(expected);
  });
});

describe("chuyên cần", () => {
  // Tháng 11/2026: ngày 1, 8 là Chủ nhật; ngày 9 là lễ; ngày 10 cả công ty chưa có dữ liệu.
  const sheet = (days: Record<number, string[]>) => ({
    days: Array.from({ length: 10 }, (_, index): DayCells => {
      const day = index + 1;
      const [a = "", b = "", c = "", d = ""] =
        days[day] ?? (day === 1 || day === 8 || day === 10 ? [] : [day === 9 ? "NL" : "8"]);
      return [a, b, c, d];
    }),
  });
  it.each([
    ["đủ công, bỏ qua Chủ nhật, lễ, ngày chưa có dữ liệu", {}, 0],
    ["nghỉ phép 1 ngày", { 2: ["P"] }, 8],
    ["nửa ngày không phép + về sớm", { 2: ["4", "1/2KP"], 3: ["7.5"] }, 4.5],
    ["ca đêm đủ giờ", { 2: ["", "", "8"] }, 0],
    ["tăng ca không bù giờ nghỉ", { 2: ["6", "3"] }, 2],
    ["nghỉ hẳn, ô trống", { 5: ["NH"], 6: [], 7: [] }, 24],
  ])("%s", (_, days, expected) => {
    expect(monthlyHoursOff([sheet(days), sheet({})], "2026-11")).toEqual([expected, 0]);
  });
});

describe("lọc bảng công công ty", () => {
  const noOrg = {
    department_id: null, department_name: null, team_id: null, team_name: null, team_department_id: null,
  };
  const org = (department: string, team: string | null) => ({
    department_id: department, department_name: `Phòng ${department}`,
    team_id: team, team_name: team && `Team ${team}`, team_department_id: team && department,
  });
  const person = (
    employee_name: string, section: string, user_id: string | null = "u",
    place: typeof noOrg | ReturnType<typeof org> = noOrg,
  ) => ({ id: employee_name, user_id, employee_code: null, employee_name, section, totals: null, days: [], hoursOff: null as number | null, ...place });
  const rows = [
    person("Nguyễn An", "Tuyển dụng", "u", org("B", "b1")), person("Trần Bình", "Tuyển Dụng", null),
    person("Lê Chi", "Tuyển dụng", "u", org("B", "b1")), person("Phạm Dung", "Lái Xe", "u", org("A", null)), person("Vũ Em", ""),
  ];
  const names = (filter: Partial<Parameters<typeof filterCompanyRows>[1]>) =>
    filterCompanyRows(rows, { q: "", departmentId: "", teamId: "", section: "", unlinkedOnly: false, diligence: "", ...filter })
      .map((row) => row.employee_name);

  it("gộp bộ phận chỉ khác hoa thường, bỏ ô trống", () => {
    expect(sectionOptions(rows)).toEqual([{ id: "lái xe", name: "Lái Xe" }, { id: "tuyển dụng", name: "Tuyển dụng" }]);
  });

  it("lọc theo bộ phận, tài khoản, từ khoá không dấu", () => {
    expect(names({})).toHaveLength(5);
    expect(names({ section: "tuyển dụng" })).toEqual(["Nguyễn An", "Trần Bình", "Lê Chi"]);
    expect(names({ section: "tuyển dụng", unlinkedOnly: true })).toEqual(["Trần Bình"]);
    expect(names({ q: "dung", section: "lái xe" })).toEqual(["Phạm Dung"]);
  });

  it("lọc chuyên cần: đúng 8 giờ vẫn được, chưa có số công thì không thuộc nhóm nào", () => {
    const withHours = [8, 8.5, 0, null].map((hoursOff, index) => ({ ...rows[index], hoursOff }));
    const kept = (diligence: "yes" | "no") =>
      filterCompanyRows(withHours, { q: "", departmentId: "", teamId: "", section: "", unlinkedOnly: false, diligence })
        .map((row) => row.employee_name);
    expect(kept("yes")).toEqual(["Nguyễn An", "Lê Chi"]);
    expect(kept("no")).toEqual(["Trần Bình"]);
  });

  it("lọc theo phòng ban, team; chưa gắn tài khoản tính là chưa phân", () => {
    expect(orgOptions(rows)).toEqual({
      departments: [{ id: "A", name: "Phòng A" }, { id: "B", name: "Phòng B" }],
      teams: [{ id: "b1", name: "Team b1", department_id: "B" }],
    });
    expect(names({ departmentId: "B" })).toEqual(["Nguyễn An", "Lê Chi"]);
    expect(names({ teamId: "b1", q: "chi" })).toEqual(["Lê Chi"]);
    expect(names({ departmentId: UNASSIGNED_FILTER })).toEqual(["Trần Bình", "Vũ Em"]);
    expect(names({ departmentId: "A", teamId: UNASSIGNED_FILTER })).toEqual(["Phạm Dung"]);
  });
});
