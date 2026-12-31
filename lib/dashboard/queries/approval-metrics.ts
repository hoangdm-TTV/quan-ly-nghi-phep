import { buildReportDataScope } from "@/lib/auth/data-scope";
import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";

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
