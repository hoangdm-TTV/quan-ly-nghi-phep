/**
 * Điểm import chung cho các truy vấn của trang Tổng quan; mỗi nhóm chức năng nằm ở một file trong
 * ./queries/. Thêm báo cáo mới thì phải lọc theo phạm vi của người xem (buildReportDataScope).
 */
export {
  getAbsenceTrend,
  type AbsenceTrendGrouping,
  type AbsenceTrendItem,
} from "./queries/absence-trend";
export {
  emptyHrAdvancedReport,
  getHrAdvancedReport,
  type HrAdvancedReport,
} from "./queries/advanced-report";
export { canViewAdvancedReport } from "./queries/advanced-report-access";
export {
  countApprovalMetricDetails,
  getApprovalMetricDetails,
  type ApprovalMetricDetail,
} from "./queries/approval-metrics";
export { getLeaveRanking, type LeaveRankingItem } from "./queries/leave-ranking";
export {
  getDashboardStats,
  getRecentActivities,
  type DashboardStats,
  type RecentActivityItem,
} from "./queries/personal";
export {
  getScopeReport,
  type ScopeReport,
  type ScopeReportDepartment,
} from "./queries/scope-report";
export type {
  DashboardLeaveStatus,
  DashboardOutOfficeStatus,
  DashboardStatusFilters,
} from "./queries/status-filters";
