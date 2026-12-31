import { buildReportDataScope } from "@/lib/auth/data-scope";
import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";
import { defaultStatusFilters, type DashboardStatusFilters } from "./status-filters";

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
