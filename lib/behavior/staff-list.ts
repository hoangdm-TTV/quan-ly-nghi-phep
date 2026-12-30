import type { BehaviorSettings } from "./settings";
import { BEHAVIOR_LEVELS, type BehaviorLevel, type BehaviorSummary } from "./signals";

/** Tính toán trên danh sách người và số dấu hiệu đã đọc. Hàm thuần: không đọc DB. */

type Summaries = ReadonlyMap<string, BehaviorSummary>;

export const NO_SIGNALS: BehaviorSummary = { level: "NORMAL", total: 0, counts: {}, lateReturnMinutes: 0 };

/** Số nhỏ hơn là cần để ý hơn. */
const severity = (level: BehaviorLevel) => BEHAVIOR_LEVELS.indexOf(level);

/** Người cần chú ý nhất đứng đầu; cùng số dấu hiệu thì giữ thứ tự đang có (theo tên). */
export function rankStaff<T extends { id: string }>(
  employees: T[],
  current: Summaries,
  level: BehaviorLevel | "" = "",
): Array<T & { summary: BehaviorSummary }> {
  return employees
    .map((employee) => ({ ...employee, summary: current.get(employee.id) ?? NO_SIGNALS }))
    .filter(({ summary }) => !level || summary.level === level)
    .sort((a, b) => severity(a.summary.level) - severity(b.summary.level) || b.summary.total - a.summary.total);
}

/** Ai mới lên mức Cần chú ý, ai đã xuống mức nhẹ hơn so với kỳ trước. */
export function levelChanges<T extends { id: string }>(
  employees: T[],
  current: Summaries,
  previous: Summaries,
): { newlyAttention: T[]; improved: T[] } {
  const levelIn = (summaries: Summaries, id: string) => summaries.get(id)?.level ?? "NORMAL";
  return {
    newlyAttention: employees.filter(
      ({ id }) => levelIn(current, id) === "ATTENTION" && levelIn(previous, id) !== "ATTENTION",
    ),
    improved: employees.filter(({ id }) => severity(levelIn(current, id)) > severity(levelIn(previous, id))),
  };
}

export type DepartmentStat = {
  /** null: những người chưa phân phòng ban. */
  id: string | null;
  name: string;
  people: number;
  attention: number;
  average: number;
  previousAverage: number;
};

/** Trung bình dấu hiệu mỗi người theo phòng ban, cao nhất trước. */
export function compareDepartments(
  employees: Array<{ id: string; department_id: string | null; department_name: string | null }>,
  current: Summaries,
  previous: Summaries,
): DepartmentStat[] {
  const departments = new Map<string | null, { name: string; ids: string[] }>();
  for (const { id, department_id, department_name } of employees) {
    const group = departments.get(department_id);
    if (group) group.ids.push(id);
    else departments.set(department_id, { name: department_name ?? "Chưa phân phòng ban", ids: [id] });
  }
  const average = (ids: string[], summaries: Summaries) =>
    ids.reduce((sum, id) => sum + (summaries.get(id)?.total ?? 0), 0) / ids.length;
  return [...departments]
    .map(([id, { name, ids }]) => ({
      id,
      name,
      people: ids.length,
      attention: ids.filter((employeeId) => current.get(employeeId)?.level === "ATTENTION").length,
      average: average(ids, current),
      previousAverage: average(ids, previous),
    }))
    .sort((a, b) => b.average - a.average || a.name.localeCompare(b.name, "vi"));
}

/** Câu tả luật giờ chấm công đang dùng, vd "07:30 – 18:00, cho phép lệch 5 phút". */
export const describeWorkHours = ({ startTime, endTime, graceMinutes }: BehaviorSettings) =>
  `${startTime} – ${endTime}, cho phép lệch ${graceMinutes} phút`;
