import { buildReportDataScope } from "@/lib/auth/data-scope";
import { query } from "@/lib/db/pool";
import {
  IS_LATE_RETURN_SQL,
  IS_NOT_LATE_RETURN_SQL,
  OVERTIME_MINUTES_SQL,
  RETURN_AT_SQL,
  RETURN_DELTA_SQL,
  RETURN_TIME_WARNING_SQL,
} from "@/lib/out-office/time-deviation";
import type { SafeUser } from "@/lib/types/user";
import { canViewAdvancedReport } from "./advanced-report-access";
import { getLeaveRanking, type LeaveRankingItem } from "./leave-ranking";
import {
  addReportStatusCondition,
  defaultStatusFilters,
  type DashboardStatusFilters,
} from "./status-filters";

export interface HrAdvancedReport {
  topLeaveEmployees: LeaveRankingItem[];
  /** Tổng số nhân viên có trong bảng xếp hạng nghỉ (để hiện "Xem tất cả"). */
  topLeaveEmployeeTotal: number;
  longLeaveCount: number;
  longLeaveRequests: Array<{
    id: string;
    employeeName: string;
    departmentName: string;
    startDate: string;
    endDate: string;
    durationDays: number;
  }>;
  lateOutOfficeDetails: Array<{
    id: string;
    employeeName: string;
    departmentName: string;
    requestDate: string;
    scheduledStartTime: string;
    scheduledEndTime: string;
    actualDepartureAt: string | null;
    actualReturnAt: string;
    reason: string | null;
    delayMinutes: number;
  }>;
  lateOutOfficeReturns: number;
  actualTracking: {
    completedCount: number;
    onTimeCount: number;
    lateCount: number;
    /** Số đơn có tăng ca và tổng phút tăng ca (sau 18:00). */
    overtimeCount: number;
    overtimeMinutes: number;
    /** Đơn tải ảnh cần lưu ý giờ về (thiếu giờ chụp / lệch > 30 phút). */
    returnWarningCount: number;
  };
}

export const emptyHrAdvancedReport: HrAdvancedReport = {
  topLeaveEmployees: [],
  topLeaveEmployeeTotal: 0,
  longLeaveCount: 0,
  longLeaveRequests: [],
  lateOutOfficeDetails: [],
  lateOutOfficeReturns: 0,
  actualTracking: {
    completedCount: 0,
    onTimeCount: 0,
    lateCount: 0,
    overtimeCount: 0,
    overtimeMinutes: 0,
    returnWarningCount: 0,
  },
};

/** Báo cáo chuyên sâu cho HR/Director/Accountant trong đúng phạm vi dữ liệu. */
export async function getHrAdvancedReport(
  user: SafeUser,
  fromDate?: string,
  toDate?: string,
  statusFilters: DashboardStatusFilters = defaultStatusFilters,
): Promise<HrAdvancedReport> {
  if (!canViewAdvancedReport(user)) return emptyHrAdvancedReport;

  const scope = buildReportDataScope(user, "u");
  const dateFilter = (column: string, params: unknown[], conditions: string[]) => {
    if (fromDate) {
      params.push(fromDate);
      conditions.push(`${column} >= $${params.length}`);
    }
    if (toDate) {
      params.push(toDate);
      conditions.push(`${column} <= $${params.length}`);
    }
  };

  const lateParams: unknown[] = [...scope.params];
  const lateConditions = [scope.whereSql];
  addReportStatusCondition(
    lateParams,
    lateConditions,
    "oo",
    statusFilters.outOfficeStatus,
    "oo.status = 'COMPLETED'",
  );
  dateFilter("oo.request_date", lateParams, lateConditions);
  const lateDetailParams: unknown[] = [...scope.params];
  const lateDetailConditions = [
    scope.whereSql,
    IS_LATE_RETURN_SQL,
  ];
  addReportStatusCondition(
    lateDetailParams,
    lateDetailConditions,
    "oo",
    statusFilters.outOfficeStatus,
    "oo.status = 'COMPLETED'",
  );
  dateFilter("oo.request_date", lateDetailParams, lateDetailConditions);
  const longLeaveParams: unknown[] = [...scope.params];
  const longLeaveConditions = [
    scope.whereSql,
    `lr.duration_days > 2`,
  ];
  addReportStatusCondition(
    longLeaveParams,
    longLeaveConditions,
    "lr",
    statusFilters.leaveStatus,
    "lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')",
  );
  if (fromDate) {
    longLeaveParams.push(fromDate);
    longLeaveConditions.push(`lr.end_date >= $${longLeaveParams.length}`);
  }
  if (toDate) {
    longLeaveParams.push(toDate);
    longLeaveConditions.push(`lr.start_date <= $${longLeaveParams.length}`);
  }

  const [
    top,
    actualTracking,
    longLeaves,
    lateDetails,
  ] = await Promise.all([
    getLeaveRanking(user, { fromDate, toDate, statusFilters, limit: 10 }),
    query<{
      completed_count: number;
      on_time_count: number;
      late_count: number;
      overtime_count: number;
      overtime_minutes: number;
      return_warning_count: number;
    }>(
      `SELECT COUNT(*)::int AS completed_count,
              (COUNT(*) FILTER (WHERE ${IS_NOT_LATE_RETURN_SQL}))::int AS on_time_count,
              (COUNT(*) FILTER (WHERE ${IS_LATE_RETURN_SQL}))::int AS late_count,
              (COUNT(*) FILTER (WHERE ${OVERTIME_MINUTES_SQL} > 0))::int AS overtime_count,
              COALESCE(SUM(${OVERTIME_MINUTES_SQL}), 0)::int AS overtime_minutes,
              (COUNT(*) FILTER (WHERE ${RETURN_TIME_WARNING_SQL}))::int AS return_warning_count
         FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
        WHERE ${lateConditions.join(" AND ")}
          AND oo.request_kind = 'OUTING' AND oo.actual_return_at IS NOT NULL`,
      lateParams,
    ),
    query<{
      id: string;
      employee_name: string;
      department_name: string;
      start_date: string;
      end_date: string;
      duration_days: number;
      total_count: number;
    }>(
      `SELECT lr.id, u.full_name AS employee_name,
              COALESCE(d.name, 'Chưa phân bổ') AS department_name,
              TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
              TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
              lr.duration_days::float AS duration_days,
              COUNT(*) OVER()::int AS total_count
         FROM leave_requests lr
         JOIN users u ON u.id = lr.employee_id
         LEFT JOIN departments d ON d.id = u.department_id
        WHERE ${longLeaveConditions.join(" AND ")}
        ORDER BY lr.duration_days DESC, lr.start_date DESC
        LIMIT 10`,
      longLeaveParams,
    ),
    query<{
      id: string;
      employee_name: string;
      department_name: string;
      request_date: string;
      scheduled_start_time: string;
      scheduled_end_time: string;
      actual_departure_at: string | null;
      actual_return_at: string;
      reason: string | null;
      delay_minutes: number;
    }>(
      `SELECT oo.id, u.full_name AS employee_name,
              COALESCE(d.name, 'Chưa phân bổ') AS department_name,
              TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
              TO_CHAR(oo.start_time, 'HH24:MI') AS scheduled_start_time,
              TO_CHAR(oo.end_time, 'HH24:MI') AS scheduled_end_time,
              TO_CHAR(oo.actual_departure_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_departure_at,
              TO_CHAR(${RETURN_AT_SQL} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_return_at,
              oo.reason,
              ${RETURN_DELTA_SQL} AS delay_minutes
         FROM out_office_requests oo
         JOIN users u ON u.id = oo.employee_id
         LEFT JOIN departments d ON d.id = u.department_id
        WHERE ${lateDetailConditions.join(" AND ")}
        ORDER BY oo.request_date DESC, oo.actual_return_at DESC
        LIMIT 10`,
      lateDetailParams,
    ),
  ]);

  return {
    topLeaveEmployees: top.items,
    topLeaveEmployeeTotal: top.total,
    longLeaveCount: Number(longLeaves.rows[0]?.total_count || 0),
    longLeaveRequests: longLeaves.rows.map((row) => ({
      id: row.id,
      employeeName: row.employee_name,
      departmentName: row.department_name,
      startDate: row.start_date,
      endDate: row.end_date,
      durationDays: Number(row.duration_days),
    })),
    lateOutOfficeDetails: lateDetails.rows.map((row) => ({
      id: row.id,
      employeeName: row.employee_name,
      departmentName: row.department_name,
      requestDate: row.request_date,
      scheduledStartTime: row.scheduled_start_time,
      scheduledEndTime: row.scheduled_end_time,
      actualDepartureAt: row.actual_departure_at,
      actualReturnAt: row.actual_return_at,
      reason: row.reason,
      delayMinutes: Number(row.delay_minutes),
    })),
    lateOutOfficeReturns: Number(actualTracking.rows[0]?.late_count || 0),
    actualTracking: {
      completedCount: Number(actualTracking.rows[0]?.completed_count || 0),
      onTimeCount: Number(actualTracking.rows[0]?.on_time_count || 0),
      lateCount: Number(actualTracking.rows[0]?.late_count || 0),
      overtimeCount: Number(actualTracking.rows[0]?.overtime_count || 0),
      overtimeMinutes: Number(actualTracking.rows[0]?.overtime_minutes || 0),
      returnWarningCount: Number(actualTracking.rows[0]?.return_warning_count || 0),
    },
  };
}
