import * as XLSX from "xlsx";

export type SheetPerson = {
  code?: string;
  name: string;
  /** Bộ phận, mặc định "Dịch vụ". */
  section?: string;
  /** ngày → [ca ngày, tăng ca ngày, ca đêm, tăng ca đêm] */
  days?: Record<number, Array<string | number | null>>;
  /** Ngày công, Ca ngày, TCN, CĐ, TCĐ, CNN, CNĐ, Lễ ngày, Lễ đêm */
  totals?: number[];
};

const LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const SHIFTS = ["Ca ngày", "Tăng ca ngày", "Ca đêm", "Tăng ca đêm", "Tiền ăn"];

/** Dựng file cùng bố cục với file của Kế toán, tháng 11/2026 (30 ngày, ngày 1 là Chủ nhật). */
export function timesheetFile(
  people: SheetPerson[],
  options: { sheetName?: string; firstWeekday?: number; extraSheets?: string[] } = {},
): Buffer {
  const days = Array.from({ length: 30 }, (_, index) => index + 1);
  const rows: unknown[][] = [
    ["CÔNG TY KIỂM THỬ"],
    // Cột ngày thừa (ngày 1 tháng sau) và các cột trùng tên phía sau, như file thật.
    ["STT", "Mã NV", "Họ và tên", "Bộ Phận", "Ca", ...days, 1,
      "Ngày công", "Ca ngày", "TCN", "CĐ", "TCĐ", "CNN", "CNĐ", "Lễ ngày", "CNĐ", "Lễ ngày"],
    [null, null, null, null, null, ...days.map((day) => LABELS[((options.firstWeekday ?? 0) + day - 1) % 7])],
  ];
  for (const person of people) {
    SHIFTS.forEach((shift, line) => {
      const cells = days.map((day) => person.days?.[day]?.[line] ?? null);
      rows.push([
        line ? null : 1, line ? null : person.code ?? null, line ? null : person.name, person.section ?? "Dịch vụ", shift,
        ...cells, null, ...(line ? [] : [...(person.totals ?? Array(9).fill("-")), 8]),
      ]);
    });
  }
  const book = XLSX.utils.book_new();
  for (const name of options.extraSheets ?? []) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Không đọc"]]), name);
  }
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  // Số lẻ < 1 của ca ngày là giờ chấm: định dạng hh:mm như Excel.
  for (const key of Object.keys(sheet)) {
    const cell = sheet[key];
    if (cell?.t === "n" && cell.v > 0.2 && cell.v < 0.5) cell.z = "hh:mm";
  }
  XLSX.utils.book_append_sheet(book, sheet, options.sheetName ?? "Tháng 11.2026");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
}
