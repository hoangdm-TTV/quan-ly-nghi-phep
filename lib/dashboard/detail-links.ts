import type { DashboardStatusFilters } from "./queries";

/** Trạng thái dùng trên trang chi tiết: "ALL" của Tổng quan = nhóm đơn đã duyệt. */
export function leaveDetailStatusOf(
  leaveStatus: DashboardStatusFilters["leaveStatus"],
): string {
  return leaveStatus === "ALL" ? "APPROVED_GROUP" : leaveStatus;
}

/** Link tới danh sách đơn nghỉ trong phạm vi báo cáo (`/dashboard/details`). */
export function buildLeaveDetailsHref({
  leaveStatus,
  fromDate,
  toDate,
  employeeId,
  departmentId,
}: {
  leaveStatus: DashboardStatusFilters["leaveStatus"];
  fromDate?: string;
  toDate?: string;
  employeeId?: string;
  departmentId?: string | null;
}): string {
  const params = new URLSearchParams({
    type: "leave",
    status: leaveDetailStatusOf(leaveStatus),
    scope: "report",
  });
  if (fromDate) params.set("from", fromDate);
  if (toDate) params.set("to", toDate);
  if (employeeId) params.set("employeeId", employeeId);
  if (departmentId !== undefined) {
    params.set("departmentId", departmentId ?? "none");
  }
  return `/dashboard/details?${params.toString()}`;
}

/** Link tới trang xếp hạng "Nghỉ nhiều nhất" đầy đủ. */
export function buildLeaveRankingHref({
  leaveStatus,
  fromDate,
  toDate,
  page,
}: {
  leaveStatus: DashboardStatusFilters["leaveStatus"];
  fromDate?: string;
  toDate?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (fromDate) params.set("from", fromDate);
  if (toDate) params.set("to", toDate);
  if (leaveStatus !== "ALL") params.set("leaveStatus", leaveStatus);
  if (page && page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/dashboard/leave-ranking${query ? `?${query}` : ""}`;
}
