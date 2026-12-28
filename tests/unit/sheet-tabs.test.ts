import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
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
