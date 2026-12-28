import { normalizeNameSearch } from "@/lib/search/name-search";
import type { SheetTabRow } from "./read-tabs";

/** Một người (hoặc một mục) trong sheet: dòng có STT và các dòng phụ bên dưới (Tăng ca ngày, Ca đêm...). */
export interface TabBlock {
  rows: SheetTabRow[];
  /** Dòng tiêu đề gần nhất phía trên. Sheet chấm theo tiếng lặp lại tiêu đề kèm ngày cho mỗi ngày. */
  header: SheetTabRow[] | null;
}

/** Sheet để trống cột STT: không gộp cả sheet thành một khối. */
const MAX_BLOCK_ROWS = 10;

const isHeader = (row: SheetTabRow) => row.cells[0]?.toLocaleLowerCase("vi") === "stt";

function groupRows(rows: SheetTabRow[]): SheetTabRow[][] {
  const groups: SheetTabRow[][] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last && !row.cells[0] && last.length < MAX_BLOCK_ROWS) last.push(row);
    else groups.push([row]);
  }
  return groups;
}

/** Chỉ tìm ngày trong tiêu đề: tiêu đề bảng công có đủ số 1–31, tìm cả thì gõ số nào cũng khớp mọi người. */
const datesOf = (header: SheetTabRow[]) =>
  header.flatMap((row) => row.cells.filter((cell) => /\d{1,2}\/\d{1,2}\/\d{4}/.test(cell)));

const matches = (rows: SheetTabRow[], header: SheetTabRow[] | null, words: string[]) => {
  const own = rows.flatMap((row) => [...row.cells, ...Object.values(row.notes ?? {})]);
  const text = normalizeNameSearch([...(header ? datesOf(header) : []), ...own].join(" "));
  return words.every((word) => text.includes(word));
};

/** Chia sheet thành từng khối theo dòng tiêu đề và lọc theo từ khoá không dấu (tìm cả ngày ghi ở tiêu đề). */
export function tabBlocks(rows: SheetTabRow[], q = ""): TabBlock[] {
  const words = normalizeNameSearch(q).split(" ").filter(Boolean);
  const groups = groupRows(rows);
  const blocks: TabBlock[] = [];
  let header: SheetTabRow[] | null = null;
  groups.forEach((group, index) => {
    if (isHeader(group[0])) {
      header = group;
      const next = groups[index + 1];
      // Tiêu đề không có dòng nào bên dưới vẫn phải hiện.
      if (next && !isHeader(next[0])) return;
      if (matches(group, null, words)) blocks.push({ rows: group, header: null });
      return;
    }
    if (matches(group, header, words)) blocks.push({ rows: group, header });
  });
  return blocks;
}
