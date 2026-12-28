import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { shortLabel } from "@/components/timesheet/day-label";
import { monthView } from "@/lib/timesheet/month-view";
import { monthOfSheetName, parseTimesheetWorkbook } from "@/lib/timesheet/parse-workbook";
import { readSheetTabs } from "@/lib/timesheet/read-tabs";
import { tabBlocks } from "@/lib/timesheet/tab-view";
import { timesheetFile } from "./timesheet-workbook";

const HEADER = (date: string) => ["STT", "Họ tên", date, "Số tiếng bị trừ"];
/** Bố cục sheet "Check theo tiếng": mỗi ngày một phần, lặp lại tiêu đề. */
const hourly = [
  HEADER("15/12/2026"), [1, "Nguyễn An", "Bảo vệ", 1], [2, "Trần Bình", "Bảo vệ", 0], [],
  HEADER("16/12/2026"), [1, "Nguyễn An", "Lễ tân", 0], [null, null, "ca đêm"], HEADER("17/12/2026"),
];

function workbook(): Buffer {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(hourly);
  sheet.D2.c = [{ a: "x", t: "======\nID#AAAB80\nVề nhà sếp\n======" }];
  sheet.F2 = { t: "s", v: "", c: [{ a: "x", t: "Ô trống có ghi chú" }] };
  sheet["!ref"] = "A1:F8";
  sheet.E2 = { t: "n", v: 46000, z: "m/d/yy" };
  XLSX.utils.book_append_sheet(book, sheet, "Bảo vệ");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Bí mật", true]]), "Ẩn");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([]), "Trống");
  book.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 1 }, { Hidden: 0 }] };
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
}

describe("đọc mọi sheet", () => {
  it("lấy cả sheet ẩn, sheet trống, số dòng, ngày kiểu Việt Nam và ghi chú", () => {
    const [tab, hidden, empty] = readSheetTabs(workbook());
    expect(tab).toMatchObject({ name: "Bảo vệ", hidden: false });
    expect(tab.rows.map((row) => row.n)).toEqual([1, 2, 3, 5, 6, 7, 8]);
    expect(tab.rows[1]).toEqual({
      n: 2, cells: ["1", "Nguyễn An", "Bảo vệ", "1", "09/12/2025", ""], notes: { 3: "Về nhà sếp", 5: "Ô trống có ghi chú" },
    });
    expect(hidden).toEqual({ name: "Ẩn", hidden: true, rows: [{ n: 1, cells: ["Bí mật", "TRUE"] }] });
    expect(empty.rows).toEqual([]);
  });
});

describe("xem sheet theo khối", () => {
  const rows = readSheetTabs(workbook())[0].rows;
  const lines = (q?: string) => tabBlocks(rows, q).map((block) => [block.header?.[0].n ?? null, ...block.rows.map((row) => row.n)]);

  it("giữ đủ mọi dòng, gộp dòng phụ, kèm tiêu đề của đúng ngày", () => {
    expect(lines()).toEqual([[1, 2], [1, 3], [5, 6, 7], [null, 8]]);
  });
  it("tìm theo tên không dấu, ngày trong tiêu đề, chữ ở dòng phụ và ghi chú", () => {
    expect(lines("nguyen an")).toEqual([[1, 2], [5, 6, 7]]);
    expect(lines("an 16/12/2026")).toEqual([[5, 6, 7]]);
    expect(lines("so tieng bi tru")).toEqual([[null, 8]]);
    expect(lines("ca dem")).toEqual([[5, 6, 7]]);
    expect(lines("nha sep")).toEqual([[1, 2]]);
  });
  it("sheet không có STT không bị gộp thành một khối", () => {
    expect(tabBlocks(Array.from({ length: 25 }, (_, n) => ({ n, cells: ["", "x"] }))).map((block) => block.rows.length)).toEqual([10, 10, 5]);
  });
});

describe("bảng công tháng gộp theo người", () => {
  const rows = readSheetTabs(timesheetFile([
    { code: "NV1", name: "Nguyễn An", days: { 2: [8, 1], 4: [4, null, "1/2P"] } },
    { code: "NV2", name: "Trần Bình" },
  ]))[0].rows;

  it("gộp 5 dòng của mỗi người, giữ đủ ô và tách tên công ty ra ngoài", () => {
    const view = monthView(tabBlocks(rows))!;
    expect(view.intro.map((row) => row.cells[0])).toEqual(["CÔNG TY KIỂM THỬ"]);
    expect(view.people.map(({ name, details, rows: own }) => [name, details, own.map((row) => row.n)])).toEqual([
      ["Nguyễn An", ["NV1", "Dịch vụ"], [4, 5, 6, 7, 8]],
      ["Trần Bình", ["NV2", "Dịch vụ"], [9, 10, 11, 12, 13]],
    ]);
    expect(view.columns[0]).toEqual({ index: 5, label: "1", weekday: "CN" });
    expect(view.people[0].rows[2].cells[view.columns[3].index]).toBe("1/2P");
  });
  it("dòng tổng cộng, ký tên ở cuối không bị gộp vào người cuối", () => {
    const footer = [{ n: 14, cells: ["", "", "", "Tổng cộng"] }, { n: 15, cells: ["", "", "Người lập"] }];
    const view = monthView(tabBlocks([...rows, ...footer]))!;
    expect(view.people.slice(1).map((person) => person.rows.length)).toEqual([5, 1, 1]);
  });
  it("cột phụ tách riêng kèm tên cột, bỏ ngày trống 00/01/1900", () => {
    const wide = [
      { n: 1, cells: ["STT", "Mã NV", "Họ và tên", "Ngày sinh", "Ngày nghỉ", "Bộ Phận", "Ca", "01", "02"] },
      { n: 2, cells: ["1", "NV1", "Nguyễn An", "17/10/1989", "00/01/1900", "Quản lý", "Ca ngày", "8.00"] },
      { n: 3, cells: ["", "", "", "", "", "Quản lý", "Tăng ca ngày", "2.50"] },
    ];
    expect(monthView(tabBlocks(wide))!.people).toMatchObject([
      { name: "Nguyễn An", details: ["NV1", "Quản lý"], extra: ["Ngày sinh: 17/10/1989"] },
    ]);
  });
  it("nhãn ô ngày: ký hiệu nghỉ ghi ở dòng Ca đêm không bị hiện thành ca đêm", () => {
    expect([shortLabel("1/2P", 2), shortLabel("7.5", 2), shortLabel("3", 3), shortLabel("1.5", 1)]).toEqual(["1/2P", "Đ 7,5", "Đ +3", "+1,5"]);
  });
  it("sheet khác hoặc bố cục lạ thì hiện nguyên sheet", () => {
    expect(monthView(tabBlocks(readSheetTabs(workbook())[0].rows))).toBeNull();
    expect(monthView(tabBlocks(rows.slice(0, 1)))).toBeNull();
  });
});

describe("sheet bảng công của tháng", () => {
  it("nhận tháng từ tên sheet", () => {
    expect(["Tháng 11.2026", "7.2026", "05.2026", " tháng 12/2026 ", "BCC (2)", "13.2026", "Tiếng T10"].map(monthOfSheetName))
      .toEqual(["2026-11", "2026-07", "2026-05", "2026-12", null, null, null]);
  });
  it("đọc được tiêu đề ngày là ô kiểu ngày tháng hiện \"01\"", () => {
    const book = XLSX.read(timesheetFile([{ code: "NV1", name: "A" }]), { cellNF: true });
    const sheet = book.Sheets["Tháng 11.2026"];
    for (let day = 1; day <= 30; day++) {
      // 46326 là 31/10/2026.
      sheet[XLSX.utils.encode_cell({ r: 1, c: 4 + day })] = { t: "n", v: 46326 + day, z: "dd" };
    }
    const bytes = XLSX.write(book, { type: "buffer", bookType: "xlsx" });
    expect(parseTimesheetWorkbook(bytes, "2026-11").rows).toHaveLength(1);
  });
});
