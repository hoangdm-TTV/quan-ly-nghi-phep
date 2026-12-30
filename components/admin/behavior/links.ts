import type { BehaviorDateView, BehaviorSelection } from "@/lib/behavior/period";
import type { SignalEvent } from "@/lib/behavior/queries";
import type { BehaviorView } from "@/lib/behavior/view";

export const BEHAVIOR_PATH = "/admin/behavior";
export const BEHAVIOR_SETTINGS_PATH = `${BEHAVIOR_PATH}/settings`;

/** Tham số ngày trên URL, cùng tên với các ô của `PeriodValueField`/`PeriodRangeFields`. */
export function dateParams(selection: BehaviorSelection): Record<string, string> {
  const { view, dayDate, weekDate, month, year, fromDate, toDate } = selection;
  const values: Record<BehaviorDateView, Record<string, string>> = {
    day: { dayDate },
    week: { weekDate },
    month: { month },
    year: { year },
    range: { from: fromDate, to: toDate },
  };
  return { view, ...values[view] };
}

/** Phần đang xem và bộ lọc dạng tham số URL, không gồm trang. */
export function viewParams(view: BehaviorView): Record<string, string> {
  const { tab, departmentId, employeeId, level } = view;
  return {
    ...dateParams(view.selection),
    ...(tab !== "staff" && { tab }),
    ...(departmentId && { departmentId }),
    ...(employeeId && { employeeId }),
    ...(level && { level }),
  };
}

export const behaviorHref = (view: BehaviorView) => `${BEHAVIOR_PATH}?${new URLSearchParams(viewParams(view))}`;

/** File Excel của phần Nhân viên theo đúng bộ lọc đang chọn. */
export const behaviorExportHref = (view: BehaviorView) =>
  `/api/admin/behavior/export?${new URLSearchParams(viewParams(view))}`;

export function employeeBehaviorHref(id: string, selection: BehaviorSelection): string {
  return `${BEHAVIOR_PATH}/${id}?${new URLSearchParams(dateParams(selection))}`;
}

const SOURCE_PATHS: Record<SignalEvent["request_type"], string> = {
  LEAVE: "/leave",
  OUT_OFFICE: "/out-office",
  ATTENDANCE: "/timesheet/attendance",
};

export const requestHref = (type: SignalEvent["request_type"], id: string) => `${SOURCE_PATHS[type]}/${id}`;
