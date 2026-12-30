/** Số giờ công bị trừ vì thiếu lần chấm theo tiếng, Kế toán ghi trong các sheet Bảo vệ, Lễ tân, PQL. */
import { normalizeNameSearch } from "@/lib/search/name-search";
import type { HourlyGroup } from "@/lib/hourly-checks/rules";
import { hoursOf } from "./cells";
import type { SheetTab } from "./read-tabs";

/** SHEET: Kế toán ghi trong Google Sheet. APP: tính từ các lần chấm trên ứng dụng. */
export interface HourlyDeduction {
  hours: number;
  source: "SHEET" | "APP";
}
/** Ngày trong tháng (từ 1) → số giờ công bị trừ. */
export type HourlyDeductions = Map<number, HourlyDeduction>;

/**
 * Mở đầu tên các sheet chấm theo tiếng, tin cậy hơn đứng trước: sheet của từng nhóm, sheet lưu cả tháng cũ
 * ("Tiếng T10"), rồi sheet Kế toán đang kiểm tra dở trong ngày.
 */
const TAB_PREFIXES = [["bao ve", "le tan", "pql"], ["tieng"], ["check theo tieng"]];
/** Có trong sheet kiểm tra chung nhưng không thuộc nhóm chấm theo tiếng. */
const EXCLUDED_SECTION = "du an";

const NAME_COLUMN = 1;
const SECTION_COLUMN = 2;
const DEDUCTED_COLUMN = 3;

const rankOf = (tabName: string) => {
  const name = normalizeNameSearch(tabName);
  return TAB_PREFIXES.findIndex((prefixes) => prefixes.some((prefix) => name.startsWith(prefix)));
};

export const isHourlyTab = (tabName: string) => rankOf(tabName) >= 0;

/** Ngày của một phần: tiêu đề "STT | Họ tên | 15/12/2026 | Số tiếng bị trừ". Tiêu đề kiểu khác thì null. */
function dateOfHeader(cells: string[]): { month: string; day: number } | null {
  const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(cells[SECTION_COLUMN] ?? "");
  if (!date || !normalizeNameSearch(cells[DEDUCTED_COLUMN] ?? "").includes("bi tru")) return null;
  return { month: `${date[3]}-${date[2].padStart(2, "0")}`, day: Number(date[1]) };
}

interface SheetEntry {
  name: string;
  section: string;
  day: number;
  deducted: number;
}

/** Mọi dòng của nhóm chấm theo tiếng trong tháng, sheet tin cậy hơn đứng trước. */
function* sheetEntries(tabs: SheetTab[], month: string): Generator<SheetEntry> {
  const ordered = tabs
    .filter((tab) => isHourlyTab(tab.name))
    .sort((a, b) => rankOf(a.name) - rankOf(b.name) || Number(a.hidden) - Number(b.hidden));
  for (const { rows } of ordered) {
    let date: ReturnType<typeof dateOfHeader> = null;
    for (const { cells } of rows) {
      if (normalizeNameSearch(cells[0] ?? "") === "stt") {
        date = dateOfHeader(cells);
        continue;
      }
      const section = normalizeNameSearch(cells[SECTION_COLUMN] ?? "");
      if (date?.month !== month || section === EXCLUDED_SECTION) continue;
      const deducted = hoursOf((cells[DEDUCTED_COLUMN] ?? "").replace(",", "."));
      yield { name: normalizeNameSearch(cells[NAME_COLUMN] ?? ""), section, day: date.day, deducted };
    }
  }
}

type SheetPerson = { id: string; employee_name: string };

/** Các sheet này không có mã nhân viên nên ghép theo tên; tên trùng nhiều người thì bỏ qua (null), không đoán. */
function idsByName(people: SheetPerson[]): Map<string, string | null> {
  const ids = new Map<string, string | null>();
  for (const { id, employee_name } of people) {
    const name = normalizeNameSearch(employee_name);
    ids.set(name, ids.has(name) ? null : id);
  }
  return ids;
}

/** Số giờ bị trừ trong tháng, theo id dòng chấm công. `people` phải là cả công ty. */
export function hourlyDeductions(tabs: SheetTab[], people: SheetPerson[], month: string): Map<string, HourlyDeductions> {
  const ids = idsByName(people);
  const byPerson = new Map<string, HourlyDeductions>();
  for (const { name, day, deducted } of sheetEntries(tabs, month)) {
    const id = ids.get(name);
    if (!id) continue;
    const days: HourlyDeductions = byPerson.get(id) ?? new Map();
    // Một ngày có ở nhiều sheet thì theo sheet tin cậy hơn, đã đọc trước.
    if (!days.has(day)) days.set(day, { hours: deducted, source: "SHEET" });
    byPerson.set(id, days);
  }
  return byPerson;
}

const groupOf = (section: string): HourlyGroup => {
  if (section.includes("bao ve")) return "SECURITY";
  if (section.includes("le tan")) return "RECEPTION";
  return section.includes("quan ly") ? "MANAGEMENT" : "SERVICE";
};

/** Người đang chấm theo tiếng trong sheet của tháng và nhóm của họ. `people` phải là cả công ty. */
export function hourlyGroupsInSheet(tabs: SheetTab[], people: SheetPerson[], month: string): Map<string, HourlyGroup> {
  const ids = idsByName(people);
  const groups = new Map<string, HourlyGroup>();
  for (const { name, section } of sheetEntries(tabs, month)) {
    const id = ids.get(name);
    if (id && !groups.has(id)) groups.set(id, groupOf(section));
  }
  return groups;
}
