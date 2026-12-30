import { query } from "@/lib/db/pool";
import { SafeUser } from "@/lib/types/user";
import { hasRole } from "@/lib/auth/roles";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import type { LeaveStatus } from "@/lib/leave/workflow";
import type { OutOfficeStatus } from "@/lib/out-office/workflow";
import {
  IS_LATE_RETURN_SQL,
  IS_NOT_LATE_RETURN_SQL,
  OVERTIME_MINUTES_SQL,
  RETURN_AT_SQL,
  RETURN_DELTA_SQL,
  RETURN_TIME_WARNING_SQL,
} from "@/lib/out-office/time-deviation";

export type DashboardLeaveStatus = "ALL" | LeaveStatus;
export type DashboardOutOfficeStatus = "ALL" | OutOfficeStatus;

export interface DashboardStatusFilters {
  leaveStatus: DashboardLeaveStatus;
  outOfficeStatus: DashboardOutOfficeStatus;
}

const defaultStatusFilters: DashboardStatusFilters = {
  leaveStatus: "ALL",
  outOfficeStatus: "ALL",
};

function addReportStatusCondition(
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

export interface ScopeReportDepartment {
  departmentId: string | null;
  departmentName: string;
  leaveTotal: number;
  leaveEmployees: number;
  leaveFilteredEmployees: number;
  leaveFilteredRequests: number;
  leaveFilteredDays: number;
  leavePending: number;
  leavePendingManager: number;
  leavePendingDirector: number;
  leaveApproved: number;
  leaveCompleted: number;
  leaveRejected: number;
  leaveCancelled: number;
  leaveDays: number;
  outOfficeTotal: number;
  outOfficeEmployees: number;
  outOfficeFilteredEmployees: number;
  outOfficePending: number;
  outOfficeApproved: number;
  outOfficeCompleted: number;
  outOfficeRejected: number;
  outOfficeCancelled: number;
  outOfficeHours: number;
  outOfficeOutingRequests: number;
  outOfficeWorkRequests: number;
  outOfficePersonalRequests: number;
  outOfficeLateArrivals: number;
  outOfficeEarlyDepartures: number;
  outOfficeLateEarlyHours: number;
  leavePendingEmployees?: number;
  leavePendingDays?: number;
  lateEarlyPendingRequests?: number;
  lateEarlyApprovedRequests?: number;
  outOfficeOutingPending?: number;
  outOfficeOutingApproved?: number;
  outOfficeOutingCompleted?: number;
  outOfficeOutingRejected?: number;
}

export interface ScopeReport {
  departments: ScopeReportDepartment[];
  totals: Omit<ScopeReportDepartment, "departmentId" | "departmentName">;
}

export interface DashboardStats {
  // Thống kê đơn nghỉ phép cá nhân
  myLeaveTotal: number;
  myLeavePending: number;
  myLeaveApproved: number;
  myLeaveRejected: number;

  // Thống kê đơn ra ngoài cá nhân
  myOutOfficeTotal: number;
  myOutOfficePending: number;
  myOutOfficeActive: number;
  myOutOfficeRecorded: number;
  myOutOfficeCompleted: number;

}

export interface RecentActivityItem {
  id: string;
  type: "LEAVE" | "OUT_OFFICE";
  title: string;
  subtitle: string;
  dateInfo: string;
  status: string;
  createdAt: Date;
  link: string;
}

/**
 * Lấy các chỉ số thống kê thực tế từ PostgreSQL cho người dùng hiện tại
 */
export async function getDashboardStats(
  user: SafeUser,
  fromDate?: string,
  toDate?: string,
): Promise<DashboardStats> {
  const leaveParams: unknown[] = [user.id];
  const leaveConditions = ["employee_id = $1"];
  const outOfficeParams: unknown[] = [user.id];
  const outOfficeConditions = ["employee_id = $1"];
  if (fromDate) {
    leaveParams.push(fromDate);
    leaveConditions.push(`end_date >= $${leaveParams.length}`);
    outOfficeParams.push(fromDate);
    outOfficeConditions.push(`request_date >= $${outOfficeParams.length}`);
  }
  if (toDate) {
    leaveParams.push(toDate);
    leaveConditions.push(`start_date <= $${leaveParams.length}`);
    outOfficeParams.push(toDate);
    outOfficeConditions.push(`request_date <= $${outOfficeParams.length}`);
  }

  // 1. Thống kê đơn nghỉ phép cá nhân
  const leaveStatsQuery = `
    SELECT 
      COUNT(*)::int AS total,
      COUNT(CASE WHEN status IN ('PENDING', 'APPROVED_BY_LEAD') THEN 1 END)::int AS pending,
      COUNT(CASE WHEN status IN ('WAITING_FOR_DOC', 'COMPLETED') THEN 1 END)::int AS approved,
      COUNT(CASE WHEN status = 'REJECTED' THEN 1 END)::int AS rejected
    FROM leave_requests
    WHERE ${leaveConditions.join(" AND ")}
  `;

  // 2. Thống kê đơn ra ngoài cá nhân
  const outOfficeStatsQuery = `
    SELECT 
      COUNT(*)::int AS total,
      COUNT(CASE WHEN status = 'PENDING' THEN 1 END)::int AS pending,
      COUNT(CASE WHEN status = 'APPROVED' THEN 1 END)::int AS active,
      COUNT(CASE WHEN status = 'RECORDED' THEN 1 END)::int AS recorded,
      COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END)::int AS completed
    FROM out_office_requests
    WHERE ${outOfficeConditions.join(" AND ")}
  `;

  const [leaveRes, outOfficeRes] = await Promise.all([
    query(leaveStatsQuery, leaveParams),
    query(outOfficeStatsQuery, outOfficeParams),
  ]);

  const leaveRow = leaveRes.rows[0] || {};
  const outOfficeRow = outOfficeRes.rows[0] || {};

  return {
    myLeaveTotal: leaveRow.total || 0,
    myLeavePending: leaveRow.pending || 0,
    myLeaveApproved: leaveRow.approved || 0,
    myLeaveRejected: leaveRow.rejected || 0,

    myOutOfficeTotal: outOfficeRow.total || 0,
    myOutOfficePending: outOfficeRow.pending || 0,
    myOutOfficeActive: outOfficeRow.active || 0,
    myOutOfficeRecorded: outOfficeRow.recorded || 0,
    myOutOfficeCompleted: outOfficeRow.completed || 0,
  };
}

/** Báo cáo tổng hợp trong cùng phạm vi dữ liệu áp dụng cho danh sách đơn. */
export async function getScopeReport(
  user: SafeUser,
  fromDate?: string,
  toDate?: string,
  statusFilters: DashboardStatusFilters = defaultStatusFilters,
): Promise<ScopeReport> {
  const scope = buildReportDataScope(user, "u");
  const leaveParams = [...scope.params];
  const leaveFilters = [scope.whereSql];
  if (fromDate) {
    leaveParams.push(fromDate);
    leaveFilters.push(`lr.end_date >= $${leaveParams.length}`);
  }
  if (toDate) {
    leaveParams.push(toDate);
    leaveFilters.push(`lr.start_date <= $${leaveParams.length}`);
  }
  if (statusFilters.leaveStatus !== "ALL") {
    leaveParams.push(statusFilters.leaveStatus);
    leaveFilters.push(`lr.status = $${leaveParams.length}`);
  }
  const outOfficeParams = [...scope.params];
  const outOfficeFilters = [scope.whereSql];
  if (fromDate) {
    outOfficeParams.push(fromDate);
    outOfficeFilters.push(`oo.request_date >= $${outOfficeParams.length}`);
  }
  if (toDate) {
    outOfficeParams.push(toDate);
    outOfficeFilters.push(`oo.request_date <= $${outOfficeParams.length}`);
  }
  if (statusFilters.outOfficeStatus !== "ALL") {
    outOfficeParams.push(statusFilters.outOfficeStatus);
    outOfficeFilters.push(`oo.status = $${outOfficeParams.length}`);
  }
  const leaveSql = `
    SELECT
      d.id AS department_id,
      COALESCE(d.name, 'Chưa phân bổ') AS department_name,
      COUNT(*)::int AS total,
      COUNT(DISTINCT lr.employee_id)::int AS filtered_employees,
      COUNT(*)::int AS filtered_requests,
      COALESCE(SUM(lr.duration_days), 0)::float AS filtered_days,
      COUNT(DISTINCT lr.employee_id) FILTER (
        WHERE lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')
      )::int AS employees,
      COUNT(DISTINCT lr.employee_id) FILTER (
        WHERE lr.status IN ('PENDING', 'APPROVED_BY_LEAD')
      )::int AS pending_employees,
      COUNT(*) FILTER (WHERE lr.status IN ('PENDING', 'APPROVED_BY_LEAD'))::int AS pending,
      COUNT(*) FILTER (
        WHERE lr.status = 'PENDING' AND ('DIRECTOR' = ANY(dm.roles)) IS NOT TRUE
      )::int AS pending_manager,
      COUNT(*) FILTER (
        WHERE lr.status = 'APPROVED_BY_LEAD'
          OR (lr.status = 'PENDING' AND 'DIRECTOR' = ANY(dm.roles))
      )::int AS pending_director,
      COUNT(*) FILTER (WHERE lr.status IN ('WAITING_FOR_DOC', 'COMPLETED'))::int AS approved,
      COUNT(*) FILTER (WHERE lr.status = 'COMPLETED')::int AS completed,
      COUNT(*) FILTER (WHERE lr.status = 'REJECTED')::int AS rejected,
      COUNT(*) FILTER (WHERE lr.status = 'CANCELLED')::int AS cancelled,
      COALESCE(SUM(lr.duration_days) FILTER (WHERE lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')), 0)::float AS days
      ,COALESCE(SUM(lr.duration_days) FILTER (WHERE lr.status IN ('PENDING', 'APPROVED_BY_LEAD')), 0)::float AS pending_days
    FROM leave_requests lr
    JOIN users u ON u.id = lr.employee_id
    LEFT JOIN users dm ON dm.id = u.manager_id
    LEFT JOIN departments d ON d.id = u.department_id
    WHERE ${leaveFilters.join(" AND ")}
    GROUP BY d.id, d.name
  `;
  const outOfficeSql = `
    SELECT
      d.id AS department_id,
      COALESCE(d.name, 'Chưa phân bổ') AS department_name,
      COUNT(*)::int AS total,
      COUNT(DISTINCT oo.employee_id)::int AS filtered_employees,
      COUNT(DISTINCT oo.employee_id) FILTER (
        WHERE oo.status IN ('APPROVED', 'COMPLETED')
      )::int AS employees,
      COUNT(*) FILTER (WHERE oo.status = 'PENDING')::int AS pending,
      COUNT(*) FILTER (WHERE oo.status = 'APPROVED')::int AS approved,
      COUNT(*) FILTER (WHERE oo.status = 'COMPLETED')::int AS completed,
      COUNT(*) FILTER (WHERE oo.status = 'REJECTED')::int AS rejected,
      COUNT(*) FILTER (WHERE oo.status = 'CANCELLED')::int AS cancelled,
      COUNT(*) FILTER (WHERE oo.request_kind = 'OUTING' AND oo.status = 'PENDING')::int AS outing_pending,
      COUNT(*) FILTER (WHERE oo.request_kind = 'OUTING' AND oo.status = 'APPROVED')::int AS outing_approved,
      COUNT(*) FILTER (WHERE oo.request_kind = 'OUTING' AND oo.status = 'COMPLETED')::int AS outing_completed,
      COUNT(*) FILTER (WHERE oo.request_kind = 'OUTING' AND oo.status = 'REJECTED')::int AS outing_rejected,
      COALESCE(SUM(oo.estimated_hours) FILTER (WHERE oo.status IN ('APPROVED', 'COMPLETED')), 0)::float AS hours,
      COUNT(*) FILTER (WHERE oo.request_kind = 'OUTING')::int AS outing_requests,
      COUNT(*) FILTER (WHERE oo.request_kind = 'OUTING' AND oo.reason_type = 'WORK')::int AS work_requests,
      COUNT(*) FILTER (WHERE oo.request_kind = 'OUTING' AND oo.reason_type = 'PERSONAL')::int AS personal_requests,
      COUNT(*) FILTER (WHERE oo.request_kind = 'LATE_ARRIVAL')::int AS late_arrivals,
      COUNT(*) FILTER (WHERE oo.request_kind = 'EARLY_DEPARTURE')::int AS early_departures,
      COUNT(*) FILTER (WHERE oo.request_kind IN ('LATE_ARRIVAL', 'EARLY_DEPARTURE') AND oo.status IN ('RECORDED', 'APPROVED', 'COMPLETED'))::int AS late_early_approved,
      COUNT(*) FILTER (WHERE oo.request_kind IN ('LATE_ARRIVAL', 'EARLY_DEPARTURE') AND oo.status = 'PENDING')::int AS late_early_pending,
      COALESCE(SUM(oo.estimated_hours) FILTER (
        WHERE oo.request_kind IN ('LATE_ARRIVAL', 'EARLY_DEPARTURE')
          AND oo.status IN ('RECORDED', 'APPROVED', 'COMPLETED')
      ), 0)::float AS late_early_hours
    FROM out_office_requests oo
    JOIN users u ON u.id = oo.employee_id
    LEFT JOIN departments d ON d.id = u.department_id
    WHERE ${outOfficeFilters.join(" AND ")}
    GROUP BY d.id, d.name
  `;

  const [leaveRes, outOfficeRes] = await Promise.all([
    query(leaveSql, leaveParams),
    query(outOfficeSql, outOfficeParams),
  ]);
  const byDepartment = new Map<string, ScopeReportDepartment>();

  for (const row of leaveRes.rows) {
    const key = row.department_id ?? "unassigned";
    byDepartment.set(key, {
      departmentId: row.department_id,
      departmentName: row.department_name,
      leaveTotal: row.total,
      leaveEmployees: row.employees,
      leaveFilteredEmployees: row.filtered_employees,
      leaveFilteredRequests: row.filtered_requests,
      leaveFilteredDays: row.filtered_days,
      leavePendingEmployees: Number(row.pending_employees || 0),
      leavePendingDays: Number(row.pending_days || 0),
      leavePending: row.pending,
      leavePendingManager: row.pending_manager,
      leavePendingDirector: row.pending_director,
      leaveApproved: row.approved,
      leaveCompleted: row.completed,
      leaveRejected: row.rejected,
      leaveCancelled: row.cancelled,
      leaveDays: row.days,
      outOfficeTotal: 0,
      outOfficeEmployees: 0,
      outOfficeFilteredEmployees: 0,
      outOfficePending: 0,
      outOfficeApproved: 0,
      outOfficeCompleted: 0,
      outOfficeRejected: 0,
      outOfficeCancelled: 0,
      outOfficeHours: 0,
      outOfficeOutingRequests: 0,
      outOfficeWorkRequests: 0,
      outOfficePersonalRequests: 0,
      outOfficeLateArrivals: 0,
      outOfficeEarlyDepartures: 0,
      outOfficeLateEarlyHours: 0,
      lateEarlyApprovedRequests: 0,
      lateEarlyPendingRequests: 0,
      outOfficeOutingPending: 0,
      outOfficeOutingApproved: 0,
      outOfficeOutingCompleted: 0,
      outOfficeOutingRejected: 0,
    });
  }

  for (const row of outOfficeRes.rows) {
    const key = row.department_id ?? "unassigned";
    const department = byDepartment.get(key) ?? {
      departmentId: row.department_id,
      departmentName: row.department_name,
      leaveTotal: 0,
      leaveEmployees: 0,
      leaveFilteredEmployees: 0,
      leaveFilteredRequests: 0,
      leaveFilteredDays: 0,
      leavePending: 0,
      leavePendingManager: 0,
      leavePendingDirector: 0,
      leaveApproved: 0,
      leaveCompleted: 0,
      leaveRejected: 0,
      leaveCancelled: 0,
      leaveDays: 0,
      outOfficeTotal: 0,
      outOfficeEmployees: 0,
      outOfficeFilteredEmployees: 0,
      outOfficePending: 0,
      outOfficeApproved: 0,
      outOfficeCompleted: 0,
      outOfficeRejected: 0,
      outOfficeCancelled: 0,
      outOfficeHours: 0,
      outOfficeOutingRequests: 0,
      outOfficeWorkRequests: 0,
      outOfficePersonalRequests: 0,
      outOfficeLateArrivals: 0,
      outOfficeEarlyDepartures: 0,
      outOfficeLateEarlyHours: 0,
      lateEarlyApprovedRequests: 0,
      lateEarlyPendingRequests: 0,
      outOfficeOutingPending: 0,
      outOfficeOutingApproved: 0,
      outOfficeOutingCompleted: 0,
      outOfficeOutingRejected: 0,
    };
    department.outOfficeTotal = row.total;
    department.outOfficeEmployees = row.employees;
    department.outOfficeFilteredEmployees = row.filtered_employees;
    department.outOfficePending = row.pending;
    department.outOfficeApproved = row.approved;
    department.outOfficeCompleted = row.completed;
    department.outOfficeRejected = row.rejected;
    department.outOfficeCancelled = row.cancelled;
    department.outOfficeHours = row.hours;
    department.outOfficeOutingRequests = row.outing_requests;
    department.outOfficeWorkRequests = row.work_requests;
    department.outOfficePersonalRequests = row.personal_requests;
    department.outOfficeLateArrivals = row.late_arrivals;
    department.outOfficeEarlyDepartures = row.early_departures;
    department.outOfficeLateEarlyHours = row.late_early_hours;
    department.outOfficeOutingPending = Number(row.outing_pending || 0);
    department.outOfficeOutingApproved = Number(row.outing_approved || 0);
    department.outOfficeOutingCompleted = Number(row.outing_completed || 0);
    department.outOfficeOutingRejected = Number(row.outing_rejected || 0);
    department.lateEarlyApprovedRequests = Number(row.late_early_approved || 0);
    department.lateEarlyPendingRequests = Number(row.late_early_pending || 0);
    byDepartment.set(key, department);
  }

  const departments: ScopeReportDepartment[] = [];
  byDepartment.forEach((department) => departments.push(department));
  departments.sort((a, b) =>
    a.departmentName.localeCompare(b.departmentName, "vi"),
  );
  const totals = departments.reduce<ScopeReport["totals"]>(
    (sum, department) => {
      for (const key of Object.keys(sum) as (keyof ScopeReport["totals"])[]) {
        sum[key] = (sum[key] ?? 0) + (department[key] ?? 0);
      }
      return sum;
    },
    {
      leaveTotal: 0,
      leaveEmployees: 0,
      leaveFilteredEmployees: 0,
      leaveFilteredRequests: 0,
      leaveFilteredDays: 0,
      leavePendingEmployees: 0,
      leavePendingDays: 0,
      leavePending: 0,
      leavePendingManager: 0,
      leavePendingDirector: 0,
      leaveApproved: 0,
      leaveCompleted: 0,
      leaveRejected: 0,
      leaveCancelled: 0,
      leaveDays: 0,
      outOfficeTotal: 0,
      outOfficeEmployees: 0,
      outOfficeFilteredEmployees: 0,
      outOfficePending: 0,
      outOfficeApproved: 0,
      outOfficeCompleted: 0,
      outOfficeRejected: 0,
      outOfficeCancelled: 0,
      outOfficeHours: 0,
      outOfficeOutingRequests: 0,
      outOfficeWorkRequests: 0,
      outOfficePersonalRequests: 0,
      outOfficeLateArrivals: 0,
      outOfficeEarlyDepartures: 0,
      outOfficeLateEarlyHours: 0,
      lateEarlyApprovedRequests: 0,
      lateEarlyPendingRequests: 0,
      outOfficeOutingPending: 0,
      outOfficeOutingApproved: 0,
      outOfficeOutingCompleted: 0,
      outOfficeOutingRejected: 0,
    },
  );

  return { departments, totals };
}

export type AbsenceTrendGrouping = "day" | "week" | "month" | "year";

export interface AbsenceTrendItem {
  period: string;
  fromDate: string;
  toDate: string;
  leaveEmployees: number;
  leaveRequests: number;
  outOfficeEmployees: number;
  outOfficeRequests: number;
}

export async function getAbsenceTrend(
  user: SafeUser,
  fromDate: string | undefined,
  toDate: string | undefined,
  grouping: AbsenceTrendGrouping,
  statusFilters: DashboardStatusFilters = defaultStatusFilters,
): Promise<AbsenceTrendItem[]> {
  const scope = buildReportDataScope(user, "u");
  // Thiếu đầu/cuối kỳ thì lấy ngày sớm/muộn nhất trong phạm vi — tính ngay
  // trong CTE `bounds` của cùng câu query (trước đây là 1 query riêng chạy trước).
  const params: unknown[] = [...scope.params, fromDate ?? null, toDate ?? null];
  const boundsSql = `
      SELECT COALESCE(
               $${scope.params.length + 1}::date,
               LEAST(
                 (SELECT MIN(lr.start_date) FROM leave_requests lr JOIN users u ON u.id = lr.employee_id WHERE ${scope.whereSql}),
                 (SELECT MIN(oo.request_date) FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id WHERE ${scope.whereSql})
               )
             ) AS from_date,
             COALESCE(
               $${scope.params.length + 2}::date,
               GREATEST(
                 (SELECT MAX(lr.end_date) FROM leave_requests lr JOIN users u ON u.id = lr.employee_id WHERE ${scope.whereSql}),
                 (SELECT MAX(oo.request_date) FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id WHERE ${scope.whereSql})
               )
             ) AS to_date`;
  // Không có đơn nào → bounds NULL → generate_series rỗng → trả [] như trước.
  const fromParam = "(SELECT from_date FROM bounds)";
  const toParam = "(SELECT to_date FROM bounds)";
  const leaveStatusCondition =
    statusFilters.leaveStatus === "ALL"
      ? "lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')"
      : (() => {
          params.push(statusFilters.leaveStatus);
          return `lr.status = $${params.length}`;
        })();
  const outOfficeStatusCondition =
    statusFilters.outOfficeStatus === "ALL"
      ? "oo.status IN ('APPROVED', 'COMPLETED')"
      : (() => {
          params.push(statusFilters.outOfficeStatus);
          return `oo.status = $${params.length}`;
        })();
  const bucketSql = {
    day: `
      SELECT periods.period_start::date AS bucket_start,
             GREATEST(periods.period_start::date, ${fromParam}::date) AS period_start,
             LEAST(periods.period_start::date, ${toParam}::date) AS period_end
        FROM generate_series(
          ${fromParam}::date::timestamp,
          ${toParam}::date::timestamp,
          INTERVAL '1 day'
        ) AS periods(period_start)`,
    week: `
      SELECT periods.period_start::date AS bucket_start,
             GREATEST(periods.period_start::date, ${fromParam}::date) AS period_start,
             LEAST(
               (periods.period_start + INTERVAL '1 week' - INTERVAL '1 day')::date,
               ${toParam}::date
             ) AS period_end
        FROM generate_series(
          DATE_TRUNC('week', ${fromParam}::date),
          DATE_TRUNC('week', ${toParam}::date),
          INTERVAL '1 week'
        ) AS periods(period_start)`,
    month: `
      SELECT periods.period_start::date AS bucket_start,
             GREATEST(periods.period_start::date, ${fromParam}::date) AS period_start,
             LEAST(
               (periods.period_start + INTERVAL '1 month' - INTERVAL '1 day')::date,
               ${toParam}::date
             ) AS period_end
        FROM generate_series(
          DATE_TRUNC('month', ${fromParam}::date),
          DATE_TRUNC('month', ${toParam}::date),
          INTERVAL '1 month'
        ) AS periods(period_start)`,
    year: `
      SELECT periods.period_start::date AS bucket_start,
             GREATEST(periods.period_start::date, ${fromParam}::date) AS period_start,
             LEAST(
               (periods.period_start + INTERVAL '1 year' - INTERVAL '1 day')::date,
               ${toParam}::date
             ) AS period_end
        FROM generate_series(
          DATE_TRUNC('year', ${fromParam}::date),
          DATE_TRUNC('year', ${toParam}::date),
          INTERVAL '1 year'
        ) AS periods(period_start)`,
  }[grouping];
  const periodFormat = {
    day: "DD/MM",
    week: "DD/MM",
    month: "MM/YYYY",
    year: "YYYY",
  }[grouping];
  const periodLabelSql =
    grouping === "week"
      ? `CASE
           WHEN DATE_TRUNC('month', b.period_start) = DATE_TRUNC('month', b.period_end)
             THEN TO_CHAR(b.period_start, 'DD') || '-' || TO_CHAR(b.period_end, 'DD/MM')
           ELSE TO_CHAR(b.period_start, 'DD/MM') || '-' || TO_CHAR(b.period_end, 'DD/MM')
         END`
      : grouping === "day"
        ? // Kỳ dài hơn 1 năm thì nhãn ngày kèm năm để khỏi trùng.
          `CASE WHEN ${toParam} - ${fromParam} > 365
             THEN TO_CHAR(b.bucket_start, 'DD/MM/YY')
             ELSE TO_CHAR(b.bucket_start, 'DD/MM')
           END`
        : `TO_CHAR(b.bucket_start, '${periodFormat}')`;

  const result = await query<{
    period: string;
    from_date: string;
    to_date: string;
    leave_employees: number;
    leave_requests: number;
    out_office_employees: number;
    out_office_requests: number;
  }>(
    `WITH bounds AS (${boundsSql}),
     buckets AS (${bucketSql}),
     leave_rows AS (
       SELECT lr.id, lr.employee_id, lr.start_date, lr.end_date
         FROM leave_requests lr
         JOIN users u ON u.id = lr.employee_id
        WHERE ${scope.whereSql}
          AND ${leaveStatusCondition}
          AND lr.end_date >= ${fromParam}::date
          AND lr.start_date <= ${toParam}::date
     ),
     out_office_rows AS (
       SELECT oo.id, oo.employee_id, oo.request_date
         FROM out_office_requests oo
         JOIN users u ON u.id = oo.employee_id
        WHERE ${scope.whereSql}
          AND ${outOfficeStatusCondition}
          AND oo.request_date BETWEEN ${fromParam}::date AND ${toParam}::date
     ),
     leave_stats AS (
       SELECT b.bucket_start,
              COUNT(DISTINCT lr.employee_id)::int AS employees,
              COUNT(DISTINCT lr.id)::int AS requests
         FROM buckets b
         LEFT JOIN leave_rows lr
           ON lr.start_date <= b.period_end
          AND lr.end_date >= b.period_start
        GROUP BY b.bucket_start
     ),
     out_office_stats AS (
       SELECT b.bucket_start,
              COUNT(DISTINCT oo.employee_id)::int AS employees,
              COUNT(DISTINCT oo.id)::int AS requests
         FROM buckets b
         LEFT JOIN out_office_rows oo
           ON oo.request_date BETWEEN b.period_start AND b.period_end
        GROUP BY b.bucket_start
     )
     SELECT ${periodLabelSql} AS period,
            TO_CHAR(b.period_start, 'YYYY-MM-DD') AS from_date,
            TO_CHAR(b.period_end, 'YYYY-MM-DD') AS to_date,
            COALESCE(l.employees, 0)::int AS leave_employees,
            COALESCE(l.requests, 0)::int AS leave_requests,
            COALESCE(o.employees, 0)::int AS out_office_employees,
            COALESCE(o.requests, 0)::int AS out_office_requests
       FROM buckets b
       LEFT JOIN leave_stats l ON l.bucket_start = b.bucket_start
       LEFT JOIN out_office_stats o ON o.bucket_start = b.bucket_start
      ORDER BY b.bucket_start`,
    params,
  );
  return result.rows.map((row) => ({
    period: row.period,
    fromDate: row.from_date,
    toDate: row.to_date,
    leaveEmployees: Number(row.leave_employees),
    leaveRequests: Number(row.leave_requests),
    outOfficeEmployees: Number(row.out_office_employees),
    outOfficeRequests: Number(row.out_office_requests),
  }));
}

export interface HrAdvancedReport {
  topLeaveEmployees: Array<{
    employeeId: string;
    employeeName: string;
    departmentName: string;
    leaveDays: number;
    leaveRequests: number;
  }>;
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

/** Vai trò được xem báo cáo chuyên sâu (Tổng quan) và trang xếp hạng nghỉ. */
export function canViewAdvancedReport(user: SafeUser): boolean {
  return (
    hasRole(user, "ADMIN") ||
    hasRole(user, "TEAM_LEAD") ||
    hasRole(user, "MANAGER") ||
    hasRole(user, "DIRECTOR") ||
    hasRole(user, "ACCOUNTANT")
  );
}

export type LeaveRankingItem = HrAdvancedReport["topLeaveEmployees"][number];

/**
 * Xếp hạng nhân viên theo tổng ngày nghỉ trong kỳ (đúng phạm vi dữ liệu).
 * `total` = số nhân viên trong bảng xếp hạng (COUNT OVER, không thêm truy vấn).
 */
export async function getLeaveRanking(
  user: SafeUser,
  {
    fromDate,
    toDate,
    statusFilters = defaultStatusFilters,
    limit,
    offset = 0,
  }: {
    fromDate?: string;
    toDate?: string;
    statusFilters?: DashboardStatusFilters;
    limit: number;
    offset?: number;
  },
): Promise<{ items: LeaveRankingItem[]; total: number }> {
  if (!canViewAdvancedReport(user)) return { items: [], total: 0 };

  const scope = buildReportDataScope(user, "u");
  const params: unknown[] = [...scope.params];
  const conditions = [scope.whereSql];
  addReportStatusCondition(
    params,
    conditions,
    "lr",
    statusFilters.leaveStatus,
    "lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')",
  );
  if (fromDate) {
    params.push(fromDate);
    conditions.push(`lr.start_date >= $${params.length}`);
  }
  if (toDate) {
    params.push(toDate);
    conditions.push(`lr.start_date <= $${params.length}`);
  }
  params.push(Math.max(1, Math.min(100, limit)));
  const limitIndex = params.length;
  params.push(Math.max(0, offset));
  const offsetIndex = params.length;

  const res = await query(
    `SELECT u.id AS employee_id,
            u.full_name AS employee_name,
            COALESCE(d.name, 'Chưa phân bổ') AS department_name,
            COALESCE(SUM(lr.duration_days), 0)::float AS leave_days,
            COUNT(*)::int AS leave_requests,
            COUNT(*) OVER ()::int AS total_count
       FROM leave_requests lr
       JOIN users u ON u.id = lr.employee_id
       LEFT JOIN departments d ON d.id = u.department_id
      WHERE ${conditions.join(" AND ")}
      GROUP BY u.id, u.full_name, d.name
      ORDER BY leave_days DESC, u.full_name ASC, u.id ASC
      LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    params,
  );

  return {
    items: res.rows.map((row) => ({
      employeeId: row.employee_id,
      employeeName: row.employee_name,
      departmentName: row.department_name,
      leaveDays: Number(row.leave_days),
      leaveRequests: Number(row.leave_requests),
    })),
    total: Number(res.rows[0]?.total_count || 0),
  };
}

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

/**
 * Lấy danh sách hoạt động gần đây của người dùng
 */
export async function getRecentActivities(
  user: SafeUser,
): Promise<RecentActivityItem[]> {
  const leaveQuery = `
    SELECT 
      id,
      'LEAVE' AS type,
      CONCAT('Nghỉ phép: ', duration_days, ' ngày làm việc') AS title,
      COALESCE(reason, 'Nghỉ phép') AS subtitle,
      CONCAT(TO_CHAR(start_date, 'DD/MM/YYYY'), ' → ', TO_CHAR(end_date, 'DD/MM/YYYY')) AS date_info,
      status,
      created_at
    FROM leave_requests
    WHERE employee_id = $1
    ORDER BY created_at DESC
    LIMIT 4
  `;

  const outOfficeQuery = `
    SELECT 
      id,
      'OUT_OFFICE' AS type,
      CASE request_kind
        WHEN 'LATE_ARRIVAL' THEN 'Đi muộn'
        WHEN 'EARLY_DEPARTURE' THEN 'Về sớm'
        ELSE CONCAT('Ra ngoài (', CASE WHEN reason_type = 'WORK' THEN 'Việc công' ELSE 'Việc riêng' END, '): ', estimated_hours, 'h')
      END AS title,
      COALESCE(reason, 'Ra ngoài') AS subtitle,
      CONCAT(TO_CHAR(request_date, 'DD/MM/YYYY'), ' (', TO_CHAR(start_time, 'HH24:MI'), ' - ', TO_CHAR(end_time, 'HH24:MI'), ')') AS date_info,
      status,
      created_at
    FROM out_office_requests
    WHERE employee_id = $1
    ORDER BY created_at DESC
    LIMIT 4
  `;

  const [leaveRes, outOfficeRes] = await Promise.all([
    query(leaveQuery, [user.id]),
    query(outOfficeQuery, [user.id]),
  ]);

  const combined: RecentActivityItem[] = [
    ...leaveRes.rows.map((r) => ({
      id: r.id,
      type: "LEAVE" as const,
      title: r.title,
      subtitle: r.subtitle,
      dateInfo: r.date_info,
      status: r.status,
      createdAt: r.created_at,
      link: `/leave/${r.id}`,
    })),
    ...outOfficeRes.rows.map((r) => ({
      id: r.id,
      type: "OUT_OFFICE" as const,
      title: r.title,
      subtitle: r.subtitle,
      dateInfo: r.date_info,
      status: r.status,
      createdAt: r.created_at,
      link: `/out-office/${r.id}`,
    })),
  ];

  // Sắp xếp giảm dần theo thời gian tạo
  combined.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return combined.slice(0, 5);
}

export interface ApprovalMetricDetail {
  id: string;
  request_type: "LEAVE" | "OUT_OFFICE";
  request_id: string;
  employee_name: string;
  department_name: string | null;
  request_date: string;
  action: string;
  comment: string | null;
  action_at: Date;
  elapsed_hours: number;
}

/** Phạm vi + khoảng ngày của lịch sử duyệt, dùng chung cho đọc và đếm. */
function approvalMetricFilter(user: SafeUser, fromDate?: string, toDate?: string) {
  const scope = buildReportDataScope(user, "u");
  const params: unknown[] = [...scope.params];
  const fromParam = fromDate ? params.push(fromDate) : 0;
  const toParam = toDate ? params.push(toDate) : 0;
  const whereSql = (requestType: "LEAVE" | "OUT_OFFICE", dateColumn: string) => `${scope.whereSql}
        AND ah.request_type = '${requestType}'
        AND ah.action IN ('APPROVED_LEAD', 'APPROVED_DIRECTOR', 'APPROVED_ADMIN', 'REJECTED')
        ${fromParam ? `AND r.${dateColumn} >= $${fromParam}::date` : ""}
        ${toParam ? `AND r.${dateColumn} <= $${toParam}::date` : ""}`;
  return { params, whereSql };
}

/** Tổng số lượt duyệt của `getApprovalMetricDetails` (để phân trang). */
export async function countApprovalMetricDetails(
  user: SafeUser,
  fromDate?: string,
  toDate?: string,
): Promise<number> {
  const { params, whereSql } = approvalMetricFilter(user, fromDate, toDate);
  const branch = (requestType: "LEAVE" | "OUT_OFFICE", table: string, dateColumn: string) => `
    (SELECT COUNT(*) FROM approval_history ah
       JOIN ${table} r ON r.id = ah.request_id
       JOIN users u ON u.id = r.employee_id
      WHERE ${whereSql(requestType, dateColumn)})`;
  const result = await query<{ total: number }>(
    `SELECT (${branch("LEAVE", "leave_requests", "start_date")}
      + ${branch("OUT_OFFICE", "out_office_requests", "request_date")})::int AS total`,
    params,
  );
  return result.rows[0].total;
}

export async function getApprovalMetricDetails(
  user: SafeUser,
  fromDate?: string,
  toDate?: string,
  pagination: { limit: number; offset: number } = { limit: 25, offset: 0 },
): Promise<ApprovalMetricDetail[]> {
  const { params, whereSql } = approvalMetricFilter(user, fromDate, toDate);
  const limitParam = params.push(Math.min(100, Math.max(1, pagination.limit)));
  const offsetParam = params.push(Math.max(0, pagination.offset));

  // Mỗi loại đơn một nhánh để điều kiện ngày nằm trên đúng cột của bảng đó (dùng được index).
  // Trang cần xem chỉ có thể nằm trong (offset + limit) dòng mới nhất của từng nhánh.
  const branch = (requestType: "LEAVE" | "OUT_OFFICE", table: string, dateColumn: string) => `
    (SELECT ah.id, ah.request_type, ah.request_id, u.full_name AS employee_name,
            d.name AS department_name,
            TO_CHAR(r.${dateColumn}, 'YYYY-MM-DD') AS request_date,
            ah.action, ah.comment, ah.created_at AS action_at,
            EXTRACT(EPOCH FROM (ah.created_at - r.created_at)) / 3600 AS elapsed_hours
       FROM approval_history ah
       JOIN ${table} r ON r.id = ah.request_id
       JOIN users u ON u.id = r.employee_id
       LEFT JOIN departments d ON d.id = u.department_id
      WHERE ${whereSql(requestType, dateColumn)}
      ORDER BY ah.created_at DESC, ah.id
      LIMIT $${limitParam}::int + $${offsetParam}::int)`;

  const result = await query<ApprovalMetricDetail>(
    `${branch("LEAVE", "leave_requests", "start_date")}
     UNION ALL
     ${branch("OUT_OFFICE", "out_office_requests", "request_date")}
     ORDER BY action_at DESC, id
     LIMIT $${limitParam}::int OFFSET $${offsetParam}::int`,
    params,
  );
  return result.rows;
}
