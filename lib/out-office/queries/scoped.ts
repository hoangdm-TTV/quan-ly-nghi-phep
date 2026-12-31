import { query } from "@/lib/db/pool";
import { pushRowLimit, type RowLimit } from "@/lib/db/row-limit";
import type { SafeUser } from "@/lib/types/user";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import { IS_LATE_RETURN_SQL, OVERTIME_MINUTES_SQL, RETURN_DELTA_SQL } from "../time-deviation";
import { OUT_OFFICE_FROM_SQL, OUT_OFFICE_TRACKED_COLUMNS_SQL } from "./select";
import type { OutOfficeDetail } from "./types";

export interface ScopedOutOfficeFilter {
  status?: string;
  requestId?: string;
  lateReturn?: boolean;
  lateEarlyOnly?: boolean;
  actualTracking?: boolean;
  /** Chỉ đơn ra ngoài đã hoàn tất có tăng ca sau 18:00. */
  overtimeOnly?: boolean;
  employeeId?: string;
  departmentId?: string;
  teamId?: string;
  fromDate?: string;
  toDate?: string;
  /** "delay": trễ về nhiều nhất trước; mặc định: mới nhất trước. */
  sort?: "latest" | "delay";
}

/** Điều kiện của danh sách đơn theo phạm vi quyền, dùng chung cho đọc và đếm. */
function scopedOutOfficeWhere(user: SafeUser, filter: ScopedOutOfficeFilter) {
  const scope = buildReportDataScope(user, "u");
  const params: unknown[] = [...scope.params];
  const conditions: string[] = [scope.whereSql];

  if (filter.status && filter.status !== "ALL") {
    if (filter.status === "TRACKED") {
      conditions.push(`oo.status IN ('APPROVED', 'COMPLETED')`);
    } else {
      params.push(filter.status);
      conditions.push(`oo.status = $${params.length}`);
    }
  }
  if (filter.lateReturn) {
    conditions.push(
      `oo.status = 'COMPLETED' AND ${IS_LATE_RETURN_SQL}`,
    );
  }
  if (filter.lateEarlyOnly) {
    conditions.push(`oo.request_kind IN ('LATE_ARRIVAL', 'EARLY_DEPARTURE')`);
  }
  if (filter.actualTracking) {
    // Chỉ đơn ra ngoài đã ghi nhận giờ về (khớp ô "đã xác nhận về" trên Tổng quan).
    conditions.push(
      "oo.status = 'COMPLETED' AND oo.request_kind = 'OUTING' AND oo.actual_return_at IS NOT NULL",
    );
  }
  if (filter.overtimeOnly) {
    conditions.push(`oo.status = 'COMPLETED' AND ${OVERTIME_MINUTES_SQL} > 0`);
  }
  if (filter.employeeId) {
    params.push(filter.employeeId);
    conditions.push(`oo.employee_id = $${params.length}`);
  }
  if (filter.departmentId === "none") {
    conditions.push(`u.department_id IS NULL`);
  } else if (filter.departmentId) {
    params.push(filter.departmentId);
    conditions.push(`u.department_id = $${params.length}`);
  }
  if (filter.requestId) {
    params.push(filter.requestId);
    conditions.push(`oo.id = $${params.length}`);
  }
  if (filter.teamId) {
    params.push(filter.teamId);
    conditions.push(`u.team_id = $${params.length}`);
  }
  if (filter.fromDate) {
    params.push(filter.fromDate);
    conditions.push(`oo.request_date >= $${params.length}`);
  }
  if (filter.toDate) {
    params.push(filter.toDate);
    conditions.push(`oo.request_date <= $${params.length}`);
  }
  return { whereSql: conditions.join(" AND "), params };
}

/** Tổng số đơn khớp bộ lọc của `getScopedOutOfficeRequests` (để phân trang). */
export async function countScopedOutOfficeRequests(
  user: SafeUser,
  filter: ScopedOutOfficeFilter = {},
): Promise<number> {
  const { whereSql, params } = scopedOutOfficeWhere(user, filter);
  const result = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
      WHERE ${whereSql}`,
    params,
  );
  return result.rows[0].total;
}

/**
 * Lấy đơn ra ngoài theo phạm vi quyền của người dùng (cá nhân / phòng / team / toàn công ty).
 * Hỗ trợ lọc theo trạng thái, nhân viên cụ thể, và khoảng ngày ra ngoài.
 */
export async function getScopedOutOfficeRequests(
  user: SafeUser,
  filter: ScopedOutOfficeFilter = {},
  rowLimit?: RowLimit,
): Promise<OutOfficeDetail[]> {
  const { whereSql, params } = scopedOutOfficeWhere(user, filter);
  const sql = `
    SELECT ${OUT_OFFICE_TRACKED_COLUMNS_SQL},
      u.roles AS applicant_roles,
      u.manager_id AS applicant_manager_id,
      u.team_id AS applicant_team_id,
      (oo.return_photo_data IS NOT NULL) AS has_return_photo
    ${OUT_OFFICE_FROM_SQL}
    WHERE ${whereSql}
    ORDER BY ${
      filter.sort === "delay"
        ? `${RETURN_DELTA_SQL} DESC NULLS LAST, oo.request_date DESC, oo.created_at DESC, oo.id`
        : "oo.request_date DESC, oo.created_at DESC, oo.id"
    }
    ${pushRowLimit(params, rowLimit)}
  `;

  const res = await query<OutOfficeDetail>(sql, params);
  return res.rows;
}
