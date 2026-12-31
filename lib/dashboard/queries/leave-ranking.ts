import { buildReportDataScope } from "@/lib/auth/data-scope";
import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";
import { canViewAdvancedReport } from "./advanced-report-access";
import {
  addReportStatusCondition,
  defaultStatusFilters,
  type DashboardStatusFilters,
} from "./status-filters";

export interface LeaveRankingItem {
  employeeId: string;
  employeeName: string;
  departmentName: string;
  leaveDays: number;
  leaveRequests: number;
}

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
  // Đơn vắt ngang đầu kỳ cũng tính, để số đơn bằng danh sách mở ra từ bảng này.
  if (fromDate) {
    params.push(fromDate);
    conditions.push(`lr.end_date >= $${params.length}`);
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
