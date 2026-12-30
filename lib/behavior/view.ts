import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import { isUuid } from "@/lib/validation/uuid";
import { parseBehaviorSelection, type BehaviorDateParams, type BehaviorSelection } from "./period";
import { BEHAVIOR_LEVELS, type BehaviorLevel } from "./signals";

export const BEHAVIOR_TABS = {
  staff: "Nhân viên",
  departments: "Phòng ban",
  praise: "Làm tốt",
  approvers: "Người duyệt",
  app: "Dùng app",
} as const;
export type BehaviorTab = keyof typeof BEHAVIOR_TABS;

/** Phần đang xem và bộ lọc, đọc từ URL; dùng chung cho trang và file Excel. */
export type BehaviorView = {
  tab: BehaviorTab;
  selection: BehaviorSelection;
  departmentId: string;
  employeeId: string;
  level: BehaviorLevel | "";
};

export type BehaviorViewParams = BehaviorDateParams &
  Partial<Record<"tab" | "departmentId" | "employeeId" | "level", string>>;

export function parseBehaviorView(params: BehaviorViewParams, today: string): BehaviorView {
  const { departmentId, employeeId } = params;
  return {
    tab: (Object.keys(BEHAVIOR_TABS) as BehaviorTab[]).find((tab) => tab === params.tab) ?? "staff",
    selection: parseBehaviorSelection(params, today),
    departmentId: departmentId === UNASSIGNED_FILTER || isUuid(departmentId) ? departmentId : "",
    employeeId: isUuid(employeeId) ? employeeId : "",
    level: BEHAVIOR_LEVELS.find((level) => level === params.level) ?? "",
  };
}

export function filterEmployees<T extends { id: string; department_id: string | null }>(
  employees: T[],
  { departmentId, employeeId }: Pick<BehaviorView, "departmentId" | "employeeId">,
): T[] {
  return employees.filter(
    (employee) =>
      (!departmentId || (employee.department_id ?? UNASSIGNED_FILTER) === departmentId) &&
      (!employeeId || employee.id === employeeId),
  );
}
