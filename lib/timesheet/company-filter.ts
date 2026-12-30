import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import { rankByName } from "@/lib/search/name-search";
import { hasDiligenceBonus, type DiligenceFilter } from "./diligence";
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

export interface TeamOption {
  id: string;
  name: string;
  department_id: string | null;
}

/** Phòng ban và team của những người có trong bảng công. */
export function orgOptions(rows: CompanyTimesheetRow[]) {
  const departments = new Map<string, { id: string; name: string }>();
  const teams = new Map<string, TeamOption>();
  for (const row of rows) {
    if (row.department_id) {
      departments.set(row.department_id, { id: row.department_id, name: row.department_name ?? "" });
    }
    if (row.team_id) {
      teams.set(row.team_id, { id: row.team_id, name: row.team_name ?? "", department_id: row.team_department_id });
    }
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "vi");
  return {
    departments: Array.from(departments.values()).sort(byName),
    teams: Array.from(teams.values()).sort(byName),
  };
}

const matchesId = (id: string | null, filter: string) =>
  !filter || (filter === UNASSIGNED_FILTER ? !id : id === filter);

export interface CompanyRowFilter {
  q: string;
  departmentId: string;
  teamId: string;
  section: string;
  unlinkedOnly: boolean;
  diligence: DiligenceFilter;
}

/** Dòng công kèm số giờ nghỉ trong tháng; null khi tháng chưa có số công. */
export type CompanyRow = CompanyTimesheetRow & {
  hoursOff: number | null;
  /** Các ngày chưa tính được, chỉ có ở tháng tính từ giờ chấm. */
  checkDays?: number[];
};

export function filterCompanyRows<T extends CompanyRow>(
  rows: T[],
  { q, departmentId, teamId, section, unlinkedOnly, diligence }: CompanyRowFilter,
): T[] {
  const kept = rows.filter(
    (row) =>
      matchesId(row.department_id, departmentId) &&
      matchesId(row.team_id, teamId) &&
      (!section || sectionKey(row.section) === section) &&
      (!unlinkedOnly || !row.user_id) &&
      (!diligence || (row.hoursOff !== null && hasDiligenceBonus(row.hoursOff) === (diligence === "yes"))),
  );
  return rankByName(
    kept,
    q,
    (row) => row.employee_name,
    (row) => `${row.employee_code ?? ""} ${row.section}`,
  );
}
