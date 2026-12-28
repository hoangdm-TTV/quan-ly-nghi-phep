import type { SheetTabRow } from "./read-tabs";
import type { TabBlock } from "./tab-view";

/** Một nhân viên: các dòng Ca ngày / Tăng ca ngày / Ca đêm / Tăng ca đêm / Tiền ăn liền nhau. */
export interface MonthPerson {
  name: string;
  stt: string;
  /** Mã NV và bộ phận, không lặp lại. */
  details: string[];
  /** Các cột khác đứng trước cột "Ca" (ngày sinh, địa chỉ...), kèm tên cột. */
  extra: string[];
  rows: SheetTabRow[];
}

export interface MonthColumn {
  /** Chỉ số cột trong sheet, từ 0. */
  index: number;
  label: string;
  /** "CN", "T2"...; trống với các cột tổng cuối bảng. */
  weekday: string;
}

export interface MonthView {
  /** Các dòng nằm trên tiêu đề, vd. tên công ty. */
  intro: SheetTabRow[];
  shiftColumn: number;
  columns: MonthColumn[];
  people: MonthPerson[];
}

/** Ô ngày trống nhưng có công thức: Excel hiện thành ngày số 0. */
const EMPTY_DATE = "00/01/1900";
const MAIN_COLUMNS = ["mã nv", "bộ phận"];

const labelOf = (cell: string | undefined) => (cell ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi");

function groupPeople(rows: SheetTabRow[], header: SheetTabRow, nameColumn: number, shiftColumn: number): MonthPerson[] {
  const groups: SheetTabRow[][] = [];
  for (const row of rows) {
    // Dòng phụ chỉ có bộ phận và tên ca; dòng khác (tổng cộng, ký tên...) đứng riêng.
    const isSubRow = !row.cells[0] && !row.cells[nameColumn] && Boolean(row.cells[shiftColumn]);
    const last = groups.at(-1);
    if (isSubRow && last?.[0].cells[shiftColumn]) last.push(row);
    else groups.push([row]);
  }
  return groups.map((group) => {
    const details = new Set<string>();
    const extra = new Set<string>();
    for (const row of group) {
      row.cells.slice(0, shiftColumn).forEach((cell, column) => {
        if (!cell || cell === EMPTY_DATE || column === 0 || column === nameColumn) return;
        const label = header.cells[column];
        if (!label || MAIN_COLUMNS.includes(labelOf(label))) details.add(cell);
        else extra.add(`${label}: ${cell}`);
      });
    }
    return {
      name: group[0].cells[nameColumn] ?? "",
      stt: group[0].cells[0] ?? "",
      details: [...details],
      extra: [...extra],
      rows: group,
    };
  });
}

/**
 * Dựng bảng công tháng, mỗi người một khối. Nhận theo tiêu đề (Họ và tên, Ca, rồi tới ngày 1), không
 * theo tên sheet. Trả về null khi bố cục khác: nơi gọi hiện nguyên sheet.
 */
export function monthView(blocks: TabBlock[]): MonthView | null {
  const headers = new Set(blocks.flatMap((block) => (block.header ? [block.header] : [])));
  const [header] = headers;
  if (headers.size !== 1 || header.length > 2) return null;

  const labels = header[0].cells.map(labelOf);
  const nameColumn = labels.indexOf("họ và tên");
  const shiftColumn = labels.indexOf("ca");
  if (nameColumn < 1 || shiftColumn < nameColumn || Number(labels[shiftColumn + 1]) !== 1) return null;

  const body = blocks.filter((block) => block.header).flatMap((block) => block.rows);
  const width = Math.max(...[...header, ...body].map((row) => row.cells.length));
  return {
    intro: blocks.filter((block) => !block.header).flatMap((block) => block.rows),
    shiftColumn,
    columns: Array.from({ length: Math.max(0, width - shiftColumn - 1) }, (_, offset) => {
      const index = shiftColumn + 1 + offset;
      return { index, label: header[0].cells[index] ?? "", weekday: header[1]?.cells[index] ?? "" };
    }),
    people: groupPeople(body, header[0], nameColumn, shiftColumn),
  };
}
