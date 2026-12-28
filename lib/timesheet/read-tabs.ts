import * as XLSX from "xlsx";
import { TimesheetFileError } from "./parse-workbook";

export interface SheetTabRow {
  /** Số dòng trong file, từ 1. */
  n: number;
  /** Chữ hiện trong từng ô, từ cột A; bỏ các ô trống cuối dòng. */
  cells: string[];
  /** Ghi chú gắn vào ô: chỉ số cột (từ 0) → nội dung. */
  notes?: Record<string, string>;
}

export interface SheetTab {
  name: string;
  hidden: boolean;
  rows: SheetTabRow[];
}

/** Mở đầu của mọi file .xlsx. Thiếu nó thì xlsx đọc file hỏng như văn bản thay vì báo lỗi. */
const XLSX_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

// PostgreSQL không lưu được ký tự NUL.
const clean = (value: unknown) => String(value ?? "").normalize("NFC").replaceAll("\u0000", "").trim();

/** Bỏ dòng "======" và "ID#..." mà Google thêm vào ghi chú khi xuất Excel. */
const cleanNote = (text: string) =>
  clean(text.split(/\r?\n/).filter((line) => !/^(=+|ID#\S*)$/.test(line.trim())).join("\n"));

function readRow(line: Array<XLSX.CellObject | undefined>, n: number): SheetTabRow | null {
  const cells: string[] = [];
  const notes: Record<string, string> = {};
  // Mảng thưa: forEach bỏ qua ô không có trong file.
  line.forEach((cell, column) => {
    if (!cell) return;
    const text = clean(cell.w ?? cell.v);
    const note = cleanNote((cell.c ?? []).map((comment) => comment.t ?? "").join("\n"));
    if (note) notes[column] = note;
    if (!text && !note) return;
    while (cells.length < column) cells.push("");
    cells[column] = text;
  });
  if (!cells.length) return null;
  return Object.keys(notes).length ? { n, cells, notes } : { n, cells };
}

/** Đọc nguyên nội dung mọi sheet trong file, kể cả sheet ẩn: chữ hiện trong ô và ghi chú. */
export function readSheetTabs(bytes: Buffer): SheetTab[] {
  let book: XLSX.WorkBook;
  try {
    if (!bytes.subarray(0, 4).equals(XLSX_MAGIC)) throw new Error("not xlsx");
    book = XLSX.read(bytes, { dense: true, cellFormula: false, cellHTML: false, dateNF: "dd/mm/yyyy" });
  } catch {
    throw new TimesheetFileError("Không đọc được file. Hãy kiểm tra lại file trên Google.");
  }
  return book.SheetNames.map((name, index) => {
    const data: Array<Array<XLSX.CellObject | undefined> | undefined> = book.Sheets[name]["!data"] ?? [];
    const rows: SheetTabRow[] = [];
    data.forEach((line, r) => {
      const row = line && readRow(line, r + 1);
      if (row) rows.push(row);
    });
    return { name: clean(name), hidden: Boolean(book.Workbook?.Sheets?.[index]?.Hidden), rows };
  });
}
