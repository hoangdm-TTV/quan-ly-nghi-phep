import { rankByName } from "@/lib/search/name-search";
import type { CompanyTimesheetRow } from "./queries";

/** File ghi lẫn "Tuyển dụng" và "Tuyển Dụng": coi là một bộ phận. */
const sectionKey = (section: string) => section.toLocaleLowerCase("vi").trim();

/** Các bộ phận trong bảng công, tên lấy theo cách viết gặp nhiều nhất. */
export function sectionOptions(rows: CompanyTimesheetRow[]): Array<{ id: string; name: string }> {
  const spellings = new Map<string, Map<string, number>>();
  for (const { section } of rows) {
    const key = sectionKey(section);
    if (!key) continue;
    const counts = spellings.get(key) ?? new Map<string, number>();
    counts.set(section, (counts.get(section) ?? 0) + 1);
    spellings.set(key, counts);
  }
  return Array.from(spellings, ([id, counts]) => ({
    id,
    name: Array.from(counts).sort((a, b) => b[1] - a[1])[0][0],
  })).sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export function filterCompanyRows(
  rows: CompanyTimesheetRow[],
  { q, section, unlinkedOnly }: { q: string; section: string; unlinkedOnly: boolean },
): CompanyTimesheetRow[] {
  const kept = rows.filter(
    (row) => (!section || sectionKey(row.section) === section) && (!unlinkedOnly || !row.user_id),
  );
  return rankByName(
    kept,
    q,
    (row) => row.employee_name,
    (row) => `${row.employee_code ?? ""} ${row.section}`,
  );
}
