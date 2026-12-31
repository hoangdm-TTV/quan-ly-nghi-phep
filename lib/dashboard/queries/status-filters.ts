import type { LeaveStatus } from "@/lib/leave/workflow";
import type { OutOfficeStatus } from "@/lib/out-office/workflow";

export type DashboardLeaveStatus = "ALL" | LeaveStatus;
export type DashboardOutOfficeStatus = "ALL" | OutOfficeStatus;

export interface DashboardStatusFilters {
  leaveStatus: DashboardLeaveStatus;
  outOfficeStatus: DashboardOutOfficeStatus;
}

export const defaultStatusFilters: DashboardStatusFilters = {
  leaveStatus: "ALL",
  outOfficeStatus: "ALL",
};

/** "ALL" thì dùng điều kiện mặc định của từng báo cáo, không thì lọc đúng trạng thái đã chọn. */
export function addReportStatusCondition(
  params: unknown[],
  conditions: string[],
  alias: "lr" | "oo",
  status: DashboardLeaveStatus | DashboardOutOfficeStatus,
  defaultCondition: string,
) {
  if (status === "ALL") {
    conditions.push(defaultCondition);
    return;
  }
  params.push(status);
  conditions.push(`${alias}.status = $${params.length}`);
}
