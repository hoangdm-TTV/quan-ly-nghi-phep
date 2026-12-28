import { normalizeNameSearch } from "@/lib/search/name-search";
import { hoursOf, isClockTime } from "./cells";
import type { DayCells } from "./types";

export interface AttendanceRow {
  /** Không có khi dòng mới xuất hiện lần đầu. */
  id?: string;
  userId: string | null;
  employeeCode: string | null;
  employeeName: string;
  section: string;
  days: DayCells[];
}

/** SYNC: file hiện tại, đè được bản cũ. UPLOAD: có thể là file cũ, chỉ điền chỗ còn thiếu. */
export type AttendanceSource = "SYNC" | "UPLOAD";

const countCells = (rows: AttendanceRow[], test: (value: string) => boolean) =>
  rows.reduce((sum, row) => sum + row.days.flat().filter(test).length, 0);
const isHours = (value: string) => hoursOf(value) > 0;
/** Số giờ công không phải dữ liệu chấm công. */
const withoutHours = (value: string) => (isHours(value) ? "" : value);

function mergeDays(old: DayCells[] | undefined, next: DayCells[], source: AttendanceSource): DayCells[] {
  const cells = next.flat();
  // Dòng còn nguyên giờ vào/ra: lấy đúng như file, kể cả chỗ vừa xoá hay sửa.
  if (source === "SYNC" && cells.some(isClockTime) && !cells.some(isHours)) return next;
  // Dòng đang hoặc đã đổi sang số công: không bỏ giờ chấm nào đã có.
  return next.map((day, index) =>
    day.map((value, shift) => {
      const before = withoutHours(old?.[index]?.[shift] ?? "");
      const after = withoutHours(value);
      const [first, second] = source === "SYNC" ? [after, before] : [before, after];
      return [first, second].find(isClockTime) ?? (first || second);
    }) as DayCells,
  );
}

const nameKey = (row: AttendanceRow) => normalizeNameSearch(row.employeeName);
const givenName = (row: AttendanceRow) => nameKey(row).split(" ").at(-1);

/** Cách nhận ra cùng một người giữa hai lần đọc, chắc chắn trước, lỏng hơn sau. */
const SAME_PERSON: Array<(old: AttendanceRow, next: AttendanceRow) => boolean> = [
  (old, next) => old.employeeCode === next.employeeCode && nameKey(old) === nameKey(next),
  // Lần trước chưa có mã, nay đã điền (hoặc ngược lại).
  (old, next) => (!old.employeeCode || !next.employeeCode) && nameKey(old) === nameKey(next),
  // Sửa lỗi gõ họ, đệm. Tên khác hẳn là mã chuyển cho người khác: không gộp.
  (old, next) => Boolean(old.employeeCode) && old.employeeCode === next.employeeCode && givenName(old) === givenName(next),
];

/**
 * Gộp giờ chấm công của một tháng. Trả về null khi không có gì để giữ: chưa từng lưu tháng này
 * và file đã toàn số giờ công (chỉ sót vài ô giờ chấm).
 */
export function mergeAttendance(
  old: AttendanceRow[],
  next: AttendanceRow[],
  source: AttendanceSource,
): AttendanceRow[] | null {
  if (!old.length) {
    const clocks = countCells(next, isClockTime);
    if (clocks < countCells(next, isHours) || (source === "UPLOAD" && !clocks)) return null;
  }
  const unused = new Set(old);
  const previous = new Map<AttendanceRow, AttendanceRow>();
  for (const isSame of SAME_PERSON) {
    for (const row of next) {
      if (previous.has(row)) continue;
      const found = Array.from(unused).find((candidate) => isSame(candidate, row));
      if (!found) continue;
      previous.set(row, found);
      unused.delete(found);
    }
  }
  const merged = next.map((row): AttendanceRow => {
    const before = previous.get(row);
    // File tải tay có thể cũ: giữ tên, mã, bộ phận đang có.
    const info = source === "UPLOAD" && before ? before : row;
    return { ...info, id: before?.id, days: mergeDays(before?.days, row.days, source) };
  });
  // Người đã bị xoá khỏi file (vd. nghỉ việc) vẫn giữ giờ chấm.
  return [...merged, ...unused];
}
