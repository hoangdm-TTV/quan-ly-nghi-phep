import { buildLeaveDetailsHref } from "@/lib/dashboard/detail-links";

/** Danh sách đơn nghỉ đã duyệt trong phạm vi báo cáo. */
export function reportLeaveHref(fromDate: string, toDate: string, employeeId?: string) {
  return buildLeaveDetailsHref({ leaveStatus: "ALL", fromDate, toDate, employeeId });
}

/** Danh sách đơn ra ngoài (hoặc chỉ đi muộn/về sớm) trong phạm vi báo cáo. */
export function reportOutOfficeHref(
  fromDate: string,
  toDate: string,
  { employeeId, lateEarly }: { employeeId?: string; lateEarly?: boolean } = {},
) {
  const params = new URLSearchParams({
    type: "out-office",
    status: "ALL",
    scope: "report",
    from: fromDate,
    to: toDate,
  });
  if (employeeId) params.set("employeeId", employeeId);
  if (lateEarly) params.set("lateEarly", "1");
  return `/dashboard/details?${params.toString()}`;
}
