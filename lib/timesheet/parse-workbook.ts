import * as XLSX from "xlsx";
import { daysInMonth, monthLabel, weekdayOf } from "./month";
import type { DayCells, ParsedRow, ParsedTimesheet, TimesheetTotals } from "./types";

/** Lỗi của file, nội dung hiện thẳng cho người tải lên. */
export class TimesheetFileError extends Error {}
/** Trong file chưa có sheet của tháng cần đọc. */
export class MissingSheetError extends TimesheetFileError {}

const MAX_SHEET_ROWS = 5000;
const HEADER_SEARCH_ROWS = 20;
const MAX_CELL_LENGTH = 20;
const MAX_TEXT_LENGTH = 200;
const SHIFTS = ["ca ngày", "tăng ca ngày", "ca đêm", "tăng ca đêm"];
const WEEKDAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Tên cột trong file → cột tổng. Cột trùng tên phía sau bị bỏ qua. */
const TOTAL_COLUMNS: Record<string, keyof TimesheetTotals> = {
  "ngày công": "workDays",
  "ca ngày": "dayHours",
  tcn: "dayOvertime",
  cđ: "nightHours",
  tcđ: "nightOvertime",
  cnn: "sundayDay",
  cnđ: "sundayNight",
  "lễ ngày": "holidayDay",
};

type Layout = {
  headerRow: number;
  code: number;
  name: number;
  section: number;
  shift: number;
  firstDay: number;
  totals: Partial<Record<keyof TimesheetTotals, number>>;
};

const cellAt = (sheet: XLSX.WorkSheet, r: number, c: number): XLSX.CellObject | undefined =>
  sheet[XLSX.utils.encode_cell({ r, c })];

function textAt(sheet: XLSX.WorkSheet, r: number, c: number): string {
  const cell = cellAt(sheet, r, c);
  if (!cell || cell.t === "e" || cell.v == null) return "";
  return String(cell.v).normalize("NFC").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT_LENGTH);
}

const labelAt = (sheet: XLSX.WorkSheet, r: number, c: number) =>
  textAt(sheet, r, c).toLocaleLowerCase("vi");

/** Chữ hiện trong ô ngày: số giờ ("7.5"), giờ chấm ("07:18") hoặc ký hiệu ("P"). */
function dayCellAt(sheet: XLSX.WorkSheet, r: number, c: number): string {
  const cell = cellAt(sheet, r, c);
  if (cell?.t === "n" && typeof cell.v === "number") {
    // Excel lưu giờ dưới dạng phần của ngày: 07:18 = 0,304...
    const clock = /^(\d{1,2}):(\d{2})/.exec(String(cell.w ?? "").trim());
    if (clock) return `${clock[1].padStart(2, "0")}:${clock[2]}`;
    return cell.v === 0 ? "" : String(Math.round(cell.v * 100) / 100);
  }
  const text = textAt(sheet, r, c).slice(0, MAX_CELL_LENGTH);
  if (text === "-") return "";
  return /^\d+,\d+$/.test(text) ? text.replace(",", ".") : text;
}

function numberAt(sheet: XLSX.WorkSheet, r: number, c: number | undefined): number {
  const value = c === undefined ? undefined : cellAt(sheet, r, c)?.v;
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}

/** "Tháng 11.2026", "7.2026", "05.2026" → "2026-11"...; tên khác → null. */
export function monthOfSheetName(name: string): string | null {
  const match = /^(?:tháng\s*)?(0?[1-9]|1[0-2])[./-](\d{4})$/i.exec(name.normalize("NFC").trim());
  return match ? `${match[2]}-${match[1].padStart(2, "0")}` : null;
}

/**
 * Tìm sheet tên "Tháng 11.2026", "7.2026", "05.2026"... File tải tay chỉ có 1 sheet không ghi
 * tháng trong tên thì lấy luôn.
 */
function findSheetName(names: string[], month: string, requireSheetName: boolean): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const matches = names.filter((name) => monthOfSheetName(name) === month);
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    throw new TimesheetFileError(`File có nhiều sheet của ${monthLabel(month)}: ${matches.join(", ")}. Hãy chỉ giữ lại một.`);
  }
  if (!requireSheetName && names.length === 1 && !/\d{1,2}[./-]\d{4}/.test(names[0])) return names[0];
  throw new MissingSheetError(`Không tìm thấy sheet "Tháng ${monthNumber}.${year}" trong file.`);
}

function findLayout(sheet: XLSX.WorkSheet, range: XLSX.Range): Layout {
  for (let r = 0; r <= Math.min(range.e.r, HEADER_SEARCH_ROWS); r++) {
    const columns = new Map<string, number>();
    for (let c = 0; c <= range.e.c; c++) {
      const label = labelAt(sheet, r, c);
      if (label && !columns.has(label)) columns.set(label, c);
    }
    const code = columns.get("mã nv");
    const name = columns.get("họ và tên");
    const section = columns.get("bộ phận");
    const shift = columns.get("ca");
    if (code === undefined || name === undefined || section === undefined || shift === undefined) continue;

    const totals: Layout["totals"] = {};
    for (const [label, key] of Object.entries(TOTAL_COLUMNS)) {
      const column = columns.get(label);
      if (column !== undefined) totals[key] = column;
    }
    // Cột lễ đêm luôn đứng ngay sau "Lễ ngày" nhưng có tháng ghi nhầm tiêu đề thành "CNĐ".
    if (totals.holidayDay !== undefined) totals.holidayNight = totals.holidayDay + 1;
    return { headerRow: r, code, name, section, shift, firstDay: shift + 1, totals };
  }
  throw new TimesheetFileError('Không tìm thấy dòng tiêu đề có các cột "Mã NV", "Họ và tên", "Bộ Phận", "Ca".');
}

/** Cột ngày phải đủ 1..cuối tháng và hàng thứ phải khớp lịch, để không nhận nhầm tháng. */
function assertDayColumns(sheet: XLSX.WorkSheet, layout: Layout, month: string) {
  const total = daysInMonth(month);
  for (let day = 1; day <= total; day++) {
    const c = layout.firstDay + day - 1;
    // Có tháng ô tiêu đề là ngày đầy đủ (01/05/2026) chỉ hiện "01": đọc chữ hiện trong ô.
    const shown = Number(cellAt(sheet, layout.headerRow, c)?.w);
    if (Number(textAt(sheet, layout.headerRow, c)) !== day && shown !== day) {
      throw new TimesheetFileError(`Thiếu hoặc sai cột ngày ${day}. ${monthLabel(month)} cần đủ cột từ 1 đến ${total}.`);
    }
    const label = textAt(sheet, layout.headerRow + 1, c).toUpperCase();
    const expected = WEEKDAY_LABELS[weekdayOf(month, day)];
    if (label && label !== expected) {
      throw new TimesheetFileError(
        `Ngày ${day} trong file ghi "${label}" nhưng theo lịch ${monthLabel(month)} là "${expected}". Hãy kiểm tra lại tháng đã chọn.`,
      );
    }
  }
}

function readTotals(sheet: XLSX.WorkSheet, r: number, columns: Layout["totals"]): TimesheetTotals {
  return {
    workDays: numberAt(sheet, r, columns.workDays),
    dayHours: numberAt(sheet, r, columns.dayHours),
    dayOvertime: numberAt(sheet, r, columns.dayOvertime),
    nightHours: numberAt(sheet, r, columns.nightHours),
    nightOvertime: numberAt(sheet, r, columns.nightOvertime),
    sundayDay: numberAt(sheet, r, columns.sundayDay),
    sundayNight: numberAt(sheet, r, columns.sundayNight),
    holidayDay: numberAt(sheet, r, columns.holidayDay),
    holidayNight: numberAt(sheet, r, columns.holidayNight),
  };
}

/**
 * Đọc bảng công một tháng từ file Excel của Kế toán. Mỗi người là một khối dòng liền nhau:
 * Ca ngày (có mã, tên) / Tăng ca ngày / Ca đêm / Tăng ca đêm / Tiền ăn.
 * Chỉ đọc sheet của tháng đó; các sheet khác trong file không được đọc nội dung.
 */
export function parseTimesheetWorkbook(
  bytes: Buffer,
  month: string,
  { requireSheetName = false }: { requireSheetName?: boolean } = {},
): ParsedTimesheet {
  let sheetName: string;
  let sheet: XLSX.WorkSheet;
  try {
    sheetName = findSheetName(XLSX.read(bytes, { bookSheets: true }).SheetNames, month, requireSheetName);
    sheet = XLSX.read(bytes, { sheets: sheetName, sheetRows: MAX_SHEET_ROWS, cellFormula: false, cellHTML: false })
      .Sheets[sheetName];
  } catch (error) {
    if (error instanceof TimesheetFileError) throw error;
    throw new TimesheetFileError("Không đọc được file. Hãy chọn đúng file Excel (.xlsx) không đặt mật khẩu.");
  }
  if (!sheet?.["!ref"]) throw new TimesheetFileError(`Sheet "${sheetName}" đang trống.`);

  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const layout = findLayout(sheet, range);
  assertDayColumns(sheet, layout, month);

  const total = daysInMonth(month);
  const rows: Array<ParsedRow & { totals: TimesheetTotals }> = [];
  for (let r = layout.headerRow + 1; r <= range.e.r; r++) {
    const employeeName = textAt(sheet, r, layout.name);
    if (!employeeName || labelAt(sheet, r, layout.shift) !== SHIFTS[0]) continue;

    const days = Array.from({ length: total }, (): DayCells => ["", "", "", ""]);
    for (let line = r; line < r + SHIFTS.length; line++) {
      if (line > r && textAt(sheet, line, layout.name)) break;
      const shift = SHIFTS.indexOf(labelAt(sheet, line, layout.shift));
      if (shift < 0) continue;
      for (let day = 0; day < total; day++) {
        days[day][shift] = dayCellAt(sheet, line, layout.firstDay + day);
      }
    }
    rows.push({
      employeeCode: textAt(sheet, r, layout.code).toUpperCase() || null,
      employeeName,
      section: textAt(sheet, r, layout.section),
      days,
      totals: readTotals(sheet, r, layout.totals),
    });
  }
  if (!rows.length) throw new TimesheetFileError(`Sheet "${sheetName}" không có nhân viên nào.`);

  // Giữa tháng chỉ vài dòng có số: phải có từ nửa số người mới coi là đã tổng hợp.
  const hasTotals = rows.filter((row) => row.totals.workDays > 0).length * 2 >= rows.length;
  return {
    sheetName,
    hasTotals,
    rows: hasTotals ? rows : rows.map((row) => ({ ...row, totals: null })),
  };
}
