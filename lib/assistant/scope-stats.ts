import { query } from "@/lib/db/pool";
import { buildReportDataScope, getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { SafeUser } from "@/lib/types/user";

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

/** Chỉ các vai trò có phạm vi rộng hơn cá nhân mới nhận số liệu tổng hợp. */
export function hasAggregateScope(user: SafeUser): boolean {
  if (user.role === "ADMIN" || user.role === "DIRECTOR" || user.role === "ACCOUNTANT") return true;
  if (user.role === "MANAGER") return Boolean(user.department_id);
  if (user.role === "TEAM_LEAD") return Boolean(user.team_id);
  return false;
}

/** Thống kê nghỉ phép/ra ngoài hôm nay, tuần này, tháng này trong đúng phạm vi quyền của người hỏi. */
export async function getAssistantScopeStats(
  user: SafeUser,
  statusLabels: Record<string, string>,
): Promise<AssistantScopeStats | null> {
  if (!hasAggregateScope(user)) return null;

  const scope = buildReportDataScope(user, "u");
  const params = scope.params;

  const [periodRes, leaveRes, outOfficeRes, pendingRes, listRes] = await Promise.all([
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
    employees_on_leave_this_week: listRes.rows.map((row) => ({
      full_name: row.full_name,
      department: row.department,
      start_date: row.start_date,
      end_date: row.end_date,
      duration_days: Number(row.duration_days),
      status: statusLabels[row.status] || row.status,
    })),
    employees_on_leave_this_week_truncated: listTotal > MAX_LISTED_EMPLOYEES,
    note: "Số người nghỉ tính theo đơn nghỉ phép còn hiệu lực (gồm cả đơn đang chờ duyệt, không tính đơn bị từ chối/đã hủy) có khoảng ngày giao với kỳ. Đơn ra ngoài không tính đơn bị từ chối/đã hủy. Tuần bắt đầu từ thứ Hai.",
  };
}
