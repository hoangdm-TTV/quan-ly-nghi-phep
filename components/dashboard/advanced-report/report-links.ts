import {
  buildLeaveDetailsHref,
  buildLeaveRankingHref,
  leaveDetailStatusOf,
} from "@/lib/dashboard/detail-links";
import type { DashboardStatusFilters } from "@/lib/dashboard/queries";

/** Kỳ và trạng thái đang xem, dùng chung cho mọi khối của báo cáo. */
export interface ReportFilter {
  reportFrom?: string;
  reportTo?: string;
  statusFilters: DashboardStatusFilters;
}

/** Bỏ trống ngày thì lấy cả kỳ báo cáo. */
interface DetailRange {
  fromDate?: string;
  toDate?: string;
  /** null = người chưa có phòng ban. */
  departmentId?: string | null;
}

/** Con số nào mở danh sách nào; giữ đúng kỳ và trạng thái để danh sách khớp con số. */
export function buildReportLinks({
  reportFrom,
  reportTo,
  statusFilters: { leaveStatus, outOfficeStatus },
}: ReportFilter) {
  const leaveDetailStatus = leaveDetailStatusOf(leaveStatus);
  const outOfficeDetailStatus =
    outOfficeStatus === "ALL" ? "TRACKED" : outOfficeStatus;
  const completedOutOfficeDetailStatus =
    outOfficeStatus === "ALL" ? "COMPLETED" : outOfficeStatus;

  const detailsHref = (
    type: "leave" | "out-office",
    status: string,
    conditions: Record<string, string> = {},
    { fromDate = reportFrom, toDate = reportTo, departmentId }: DetailRange = {},
  ) => {
    const params = new URLSearchParams({ type, status, scope: "report", ...conditions });
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (departmentId !== undefined) {
      params.set("departmentId", departmentId ?? "none");
    }
    return `/dashboard/details?${params.toString()}`;
  };

  return {
    leaves: ({
      fromDate = reportFrom,
      toDate = reportTo,
      ...rest
    }: DetailRange & { employeeId?: string } = {}) =>
      buildLeaveDetailsHref({ leaveStatus, fromDate, toDate, ...rest }),
    leaveRequest: (requestId: string) =>
      detailsHref("leave", leaveDetailStatus, { requestId }),
    longLeaves: () => detailsHref("leave", leaveDetailStatus, { long: "1" }),
    leaveRanking: () =>
      buildLeaveRankingHref({ leaveStatus, fromDate: reportFrom, toDate: reportTo }),

    outOffices: (range?: DetailRange) =>
      detailsHref("out-office", outOfficeDetailStatus, {}, range),
    /** Không lọc trạng thái thì gồm mọi đơn, còn outOffices chỉ gồm đơn đã duyệt. */
    allOutOffices: () => detailsHref("out-office", outOfficeStatus),
    confirmedReturns: () =>
      detailsHref("out-office", completedOutOfficeDetailStatus, { actual: "1" }),
    overtimeReturns: () =>
      detailsHref("out-office", completedOutOfficeDetailStatus, { actual: "1", overtime: "1" }),
    lateReturns: () =>
      detailsHref("out-office", completedOutOfficeDetailStatus, { late: "1" }),
    lateReturn: (requestId: string) =>
      detailsHref("out-office", completedOutOfficeDetailStatus, { late: "1", actual: "1", requestId }),
  };
}
