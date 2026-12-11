import { query } from "@/lib/db/pool";
import { buildReportDataScope, getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { SafeUser } from "@/lib/types/user";
import { hasRole } from "@/lib/auth/roles";
import {
  IS_LATE_RETURN_SQL,
  OVERTIME_MINUTES_SQL,
  RETURN_TIME_WARNING_SQL,
} from "@/lib/out-office/time-deviation";

/** Số người tối đa liệt kê theo tên để gửi cho trợ lý AI. */
const MAX_LISTED_EMPLOYEES = 30;

/** Đơn nghỉ còn hiệu lực (không tính bị từ chối/đã hủy). */
const ACTIVE_LEAVE_STATUSES = "('PENDING', 'APPROVED_BY_LEAD', 'WAITING_FOR_DOC', 'COMPLETED')";
const EXCLUDED_OUT_OFFICE_STATUSES = "('REJECTED', 'CANCELLED')";

/** Mốc thời gian tính theo giờ Việt Nam; tuần bắt đầu từ thứ Hai. */
const PERIODS_CTE = `
  WITH p AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today),
  r AS (
    SELECT today,
           date_trunc('week', today)::date AS week_start,
           (date_trunc('week', today) + interval '6 day')::date AS week_end,
           date_trunc('month', today)::date AS month_start,
           (date_trunc('month', today) + interval '1 month - 1 day')::date AS month_end
      FROM p
  )`;

export interface AssistantScopeStats {
  scope: string;
  periods: { today: string; week: string; month: string };
  leave: {
    employees_on_leave_today: number;
    employees_on_leave_this_week: number;
    employees_on_leave_this_month: number;
    requests_overlapping_this_week: number;
    requests_overlapping_this_month: number;
    pending_approval_requests: number;
  };
  out_office: {
    requests_today: number;
    employees_today: number;
    requests_this_week: number;
    employees_this_week: number;
    requests_this_month: number;
    pending_approval_requests: number;
  };
  /** Đơn ra ngoài đã hoàn tất có giờ về: về muộn (≤18:00) và tăng ca sau 18:00. */
  overtime_and_late_return: OvertimeLateSummary;
  overtime_by_employee_this_month: Array<{
    full_name: string;
    department: string;
    overtime_minutes: number;
    overtime_requests: number;
  }>;
  overtime_by_employee_this_month_truncated: boolean;
  employees_on_leave_this_week: Array<{
    full_name: string;
    department: string;
    start_date: string;
    end_date: string;
    duration_days: number;
    status: string;
  }>;
  employees_on_leave_this_week_truncated: boolean;
  note: string;
}

export interface OvertimeLateSummary {
  overtime_minutes_this_week: number;
  overtime_requests_this_week: number;
  overtime_minutes_this_month: number;
  overtime_requests_this_month: number;
  late_returns_this_week: number;
  late_returns_this_month: number;
  photo_return_time_warnings_this_month: number;
}

/** Đơn ra ngoài đã hoàn tất, có giờ về, trong tuần/tháng này (bảng oo, users u, CTE r). */
const RETURNED_OUTING_IN_PERIOD_SQL = `oo.status = 'COMPLETED'
         AND oo.request_kind = 'OUTING'
         AND oo.actual_return_at IS NOT NULL
         AND oo.request_date BETWEEN LEAST(r.week_start, r.month_start) AND GREATEST(r.week_end, r.month_end)`;

const OVERTIME_LATE_SELECT_SQL = `
         COALESCE(SUM(${OVERTIME_MINUTES_SQL}) FILTER (WHERE oo.request_date BETWEEN r.week_start AND r.week_end), 0)::int AS ot_week_min,
         COUNT(*) FILTER (WHERE oo.request_date BETWEEN r.week_start AND r.week_end AND ${OVERTIME_MINUTES_SQL} > 0)::int AS ot_week_req,
         COALESCE(SUM(${OVERTIME_MINUTES_SQL}) FILTER (WHERE oo.request_date BETWEEN r.month_start AND r.month_end), 0)::int AS ot_month_min,
         COUNT(*) FILTER (WHERE oo.request_date BETWEEN r.month_start AND r.month_end AND ${OVERTIME_MINUTES_SQL} > 0)::int AS ot_month_req,
         COUNT(*) FILTER (WHERE oo.request_date BETWEEN r.week_start AND r.week_end AND ${IS_LATE_RETURN_SQL})::int AS late_week,
         COUNT(*) FILTER (WHERE oo.request_date BETWEEN r.month_start AND r.month_end AND ${IS_LATE_RETURN_SQL})::int AS late_month,
         COUNT(*) FILTER (WHERE oo.request_date BETWEEN r.month_start AND r.month_end AND ${RETURN_TIME_WARNING_SQL})::int AS warn_month`;

function toOvertimeLateSummary(row: Record<string, number> | undefined): OvertimeLateSummary {
  return {
    overtime_minutes_this_week: row?.ot_week_min || 0,
    overtime_requests_this_week: row?.ot_week_req || 0,
    overtime_minutes_this_month: row?.ot_month_min || 0,
    overtime_requests_this_month: row?.ot_month_req || 0,
    late_returns_this_week: row?.late_week || 0,
    late_returns_this_month: row?.late_month || 0,
    photo_return_time_warnings_this_month: row?.warn_month || 0,
  };
}

export const OVERTIME_RULE_NOTE =
  "Tăng ca chỉ tính cho đơn ra ngoài đã hoàn tất: thời gian ở ngoài sau 18:00, tối đa theo mức từng người (thường 60 phút; lái xe, tạp vụ, bảo vệ 180 phút). Về muộn = về sau giờ đăng ký và không muộn hơn 18:00. Số phút đổi sang giờ khi trả lời.";

/** Tăng ca và về muộn của chính người hỏi trong tuần/tháng này. */
export async function getPersonalOvertimeStats(userId: string): Promise<OvertimeLateSummary> {
  const res = await query<Record<string, number>>(
    `${PERIODS_CTE}
     SELECT ${OVERTIME_LATE_SELECT_SQL}
       FROM out_office_requests oo
       JOIN users u ON u.id = oo.employee_id
       CROSS JOIN r
      WHERE oo.employee_id = $1 AND ${RETURNED_OUTING_IN_PERIOD_SQL}`,
    [userId],
  );
  return toOvertimeLateSummary(res.rows[0]);
}

/** Chỉ các vai trò có phạm vi rộng hơn cá nhân mới nhận số liệu tổng hợp. */
export function hasAggregateScope(user: SafeUser): boolean {
  return (
    hasRole(user, "ADMIN") ||
    hasRole(user, "DIRECTOR") ||
    hasRole(user, "ACCOUNTANT") ||
    (hasRole(user, "MANAGER") && Boolean(user.department_id)) ||
    (hasRole(user, "TEAM_LEAD") && Boolean(user.team_id))
  );
}

/** Thống kê nghỉ phép/ra ngoài hôm nay, tuần này, tháng này trong đúng phạm vi quyền của người hỏi. */
export async function getAssistantScopeStats(
  user: SafeUser,
  statusLabels: Record<string, string>,
): Promise<AssistantScopeStats | null> {
  if (!hasAggregateScope(user)) return null;

  const scope = buildReportDataScope(user, "u");
  const params = scope.params;

  const [periodRes, leaveRes, outOfficeRes, pendingRes, listRes, overtimeRes, overtimeListRes] = await Promise.all([
    query<{ today: string; week: string; month: string }>(
      `${PERIODS_CTE}
       SELECT TO_CHAR(today, 'DD/MM/YYYY') AS today,
              TO_CHAR(week_start, 'DD/MM/YYYY') || ' - ' || TO_CHAR(week_end, 'DD/MM/YYYY') AS week,
              TO_CHAR(month_start, 'MM/YYYY') AS month
         FROM r`,
    ),
    query<Record<string, number>>(
      `${PERIODS_CTE}
       SELECT
         COUNT(DISTINCT lr.employee_id) FILTER (WHERE lr.start_date <= r.today AND lr.end_date >= r.today)::int AS today_emp,
         COUNT(DISTINCT lr.employee_id) FILTER (WHERE lr.start_date <= r.week_end AND lr.end_date >= r.week_start)::int AS week_emp,
         COUNT(DISTINCT lr.employee_id) FILTER (WHERE lr.start_date <= r.month_end AND lr.end_date >= r.month_start)::int AS month_emp,
         COUNT(*) FILTER (WHERE lr.start_date <= r.week_end AND lr.end_date >= r.week_start)::int AS week_req,
         COUNT(*) FILTER (WHERE lr.start_date <= r.month_end AND lr.end_date >= r.month_start)::int AS month_req
       FROM leave_requests lr
       JOIN users u ON u.id = lr.employee_id
       CROSS JOIN r
       WHERE ${scope.whereSql}
         AND lr.status IN ${ACTIVE_LEAVE_STATUSES}
         AND lr.start_date <= GREATEST(r.week_end, r.month_end)
         AND lr.end_date >= LEAST(r.week_start, r.month_start)`,
      params,
    ),
    query<Record<string, number>>(
      `${PERIODS_CTE}
       SELECT
         COUNT(*) FILTER (WHERE oo.request_date = r.today)::int AS today_req,
         COUNT(DISTINCT oo.employee_id) FILTER (WHERE oo.request_date = r.today)::int AS today_emp,
         COUNT(*) FILTER (WHERE oo.request_date BETWEEN r.week_start AND r.week_end)::int AS week_req,
         COUNT(DISTINCT oo.employee_id) FILTER (WHERE oo.request_date BETWEEN r.week_start AND r.week_end)::int AS week_emp,
         COUNT(*) FILTER (WHERE oo.request_date BETWEEN r.month_start AND r.month_end)::int AS month_req
       FROM out_office_requests oo
       JOIN users u ON u.id = oo.employee_id
       CROSS JOIN r
       WHERE ${scope.whereSql}
         AND oo.status NOT IN ${EXCLUDED_OUT_OFFICE_STATUSES}
         AND oo.request_date BETWEEN LEAST(r.week_start, r.month_start) AND GREATEST(r.week_end, r.month_end)`,
      params,
    ),
    query<{ leave_pending: number; out_office_pending: number }>(
      `SELECT
         (SELECT COUNT(*)::int FROM leave_requests lr JOIN users u ON u.id = lr.employee_id
           WHERE ${scope.whereSql} AND lr.status IN ('PENDING', 'APPROVED_BY_LEAD')) AS leave_pending,
         (SELECT COUNT(*)::int FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
           WHERE ${scope.whereSql} AND oo.status = 'PENDING') AS out_office_pending`,
      params,
    ),
    query<{ full_name: string; department: string; start_date: string; end_date: string; duration_days: string; status: string; total: number }>(
      `${PERIODS_CTE}
       SELECT u.full_name,
              COALESCE(d.name, 'Chưa phân bổ') AS department,
              TO_CHAR(lr.start_date, 'DD/MM/YYYY') AS start_date,
              TO_CHAR(lr.end_date, 'DD/MM/YYYY') AS end_date,
              lr.duration_days::text,
              lr.status,
              COUNT(*) OVER ()::int AS total
         FROM leave_requests lr
         JOIN users u ON u.id = lr.employee_id
         LEFT JOIN departments d ON d.id = u.department_id
         CROSS JOIN r
        WHERE ${scope.whereSql}
          AND lr.status IN ${ACTIVE_LEAVE_STATUSES}
          AND lr.start_date <= r.week_end AND lr.end_date >= r.week_start
        ORDER BY lr.start_date, u.full_name
        LIMIT ${MAX_LISTED_EMPLOYEES}`,
      params,
    ),
    query<Record<string, number>>(
      `${PERIODS_CTE}
       SELECT ${OVERTIME_LATE_SELECT_SQL}
         FROM out_office_requests oo
         JOIN users u ON u.id = oo.employee_id
         CROSS JOIN r
        WHERE ${scope.whereSql} AND ${RETURNED_OUTING_IN_PERIOD_SQL}`,
      params,
    ),
    query<{ full_name: string; department: string; overtime_minutes: number; overtime_requests: number; total: number }>(
      `${PERIODS_CTE}
       SELECT u.full_name,
              COALESCE(d.name, 'Chưa phân bổ') AS department,
              SUM(${OVERTIME_MINUTES_SQL})::int AS overtime_minutes,
              COUNT(*)::int AS overtime_requests,
              COUNT(*) OVER ()::int AS total
         FROM out_office_requests oo
         JOIN users u ON u.id = oo.employee_id
         LEFT JOIN departments d ON d.id = u.department_id
         CROSS JOIN r
        WHERE ${scope.whereSql} AND ${RETURNED_OUTING_IN_PERIOD_SQL}
          AND oo.request_date BETWEEN r.month_start AND r.month_end
          AND ${OVERTIME_MINUTES_SQL} > 0
        GROUP BY u.id, u.full_name, d.name
        ORDER BY overtime_minutes DESC, u.full_name
        LIMIT ${MAX_LISTED_EMPLOYEES}`,
      params,
    ),
  ]);

  const leave = leaveRes.rows[0] || {};
  const outOffice = outOfficeRes.rows[0] || {};
  const pending = pendingRes.rows[0];
  const listTotal = listRes.rows[0]?.total || 0;

  return {
    scope: getUserDataScopeLabel(user),
    periods: periodRes.rows[0] || { today: "", week: "", month: "" },
    leave: {
      employees_on_leave_today: leave.today_emp || 0,
      employees_on_leave_this_week: leave.week_emp || 0,
      employees_on_leave_this_month: leave.month_emp || 0,
      requests_overlapping_this_week: leave.week_req || 0,
      requests_overlapping_this_month: leave.month_req || 0,
      pending_approval_requests: pending?.leave_pending || 0,
    },
    out_office: {
      requests_today: outOffice.today_req || 0,
      employees_today: outOffice.today_emp || 0,
      requests_this_week: outOffice.week_req || 0,
      employees_this_week: outOffice.week_emp || 0,
      requests_this_month: outOffice.month_req || 0,
      pending_approval_requests: pending?.out_office_pending || 0,
    },
    overtime_and_late_return: toOvertimeLateSummary(overtimeRes.rows[0]),
    overtime_by_employee_this_month: overtimeListRes.rows.map((row) => ({
      full_name: row.full_name,
      department: row.department,
      overtime_minutes: Number(row.overtime_minutes),
      overtime_requests: Number(row.overtime_requests),
    })),
    overtime_by_employee_this_month_truncated:
      (overtimeListRes.rows[0]?.total || 0) > MAX_LISTED_EMPLOYEES,
    employees_on_leave_this_week: listRes.rows.map((row) => ({
      full_name: row.full_name,
      department: row.department,
      start_date: row.start_date,
      end_date: row.end_date,
      duration_days: Number(row.duration_days),
      status: statusLabels[row.status] || row.status,
    })),
    employees_on_leave_this_week_truncated: listTotal > MAX_LISTED_EMPLOYEES,
    note: "Số người nghỉ tính theo đơn nghỉ phép còn hiệu lực (gồm cả đơn đang chờ duyệt, không tính đơn bị từ chối/đã hủy) có khoảng ngày giao với kỳ. Đơn ra ngoài không tính đơn bị từ chối/đã hủy. Tuần bắt đầu từ thứ Hai. " + OVERTIME_RULE_NOTE,
  };
}
