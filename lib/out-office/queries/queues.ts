import { cache } from "react";
import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";
import {
  canApproveOutOfficeRequests,
  canConfirmOutOfficeDepartures,
  canConfirmOutOfficeReturns,
  getLedTeamIds,
  hasRole,
} from "@/lib/auth/roles";
import { OUT_OFFICE_BASE_COLUMNS_SQL, OUT_OFFICE_FROM_SQL } from "./select";
import type { OutOfficeDetail } from "./types";

/** Hàng đợi của Bảo vệ và Kế toán ($1 = người xem); danh sách và số đếm cùng dùng để không lệch nhau. */
const DEPARTURE_QUEUE_WHERE_SQL = `oo.status = 'APPROVED'
      AND oo.request_kind IN ('OUTING', 'EARLY_DEPARTURE')
      AND oo.actual_departure_at IS NULL
      AND oo.employee_id <> $1`;
const RETURN_QUEUE_WHERE_SQL = `oo.status = 'APPROVED'
      AND oo.request_kind = 'OUTING'
      AND oo.actual_departure_at IS NOT NULL
      AND oo.employee_id <> $1`;

type QueuePagination = { limit: number; offset: number };

/** LIMIT/OFFSET của hàng đợi; đọc dư một dòng để biết còn trang sau. */
function queueLimitSql(params: unknown[], pagination?: QueuePagination) {
  if (!pagination) return "";
  return `LIMIT $${params.push(Math.min(100, pagination.limit) + 1)} OFFSET $${params.push(Math.max(0, pagination.offset))}`;
}

/** Điều kiện SQL "đơn thuộc quyền duyệt của người này"; cùng quy tắc với getOutOfficeAuthority. */
function getOutOfficeApprovalScope(approver: SafeUser): {
  scope: string;
  params: Array<string | string[]>;
} {
  const params: Array<string | string[]> = [approver.id];
  if (hasRole(approver, "ADMIN")) return { scope: "TRUE", params };
  const scopes = ["u.manager_id = $1"];
  if (hasRole(approver, "DIRECTOR")) scopes.push("NOT ('DIRECTOR' = ANY(u.roles))");
  const ledTeamIds = getLedTeamIds(approver);
  if (ledTeamIds.length) {
    params.push(ledTeamIds);
    scopes.push(`u.team_id = ANY($${params.length}::uuid[])`);
  }
  return { scope: `(${scopes.join(" OR ")})`, params };
}

/**
 * FROM + WHERE của ba hàng đợi ra ngoài ($1 = người xem), null khi không có quyền. Số đếm ở từng trang
 * và lượt hỏi nền (lib/dashboard/updates.ts) cùng lấy từ đây nên không lệch nhau.
 */
export function pendingOutOfficeQueuesSql(user: SafeUser) {
  const { scope, params } = getOutOfficeApprovalScope(user);
  return {
    params,
    approvals: canApproveOutOfficeRequests(user)
      ? `FROM out_office_requests oo JOIN users u ON u.id=oo.employee_id
      WHERE oo.employee_id <> $1 AND oo.status='PENDING' AND ${scope}`
      : null,
    departures: canConfirmOutOfficeDepartures(user)
      ? `FROM out_office_requests oo WHERE ${DEPARTURE_QUEUE_WHERE_SQL}`
      : null,
    returns: canConfirmOutOfficeReturns(user)
      ? `FROM out_office_requests oo WHERE ${RETURN_QUEUE_WHERE_SQL}`
      : null,
  };
}

/**
 * Lấy hàng đợi đơn ra ngoài theo cấp duyệt trực tiếp.
 */
export async function getPendingOutOfficeRequestsForApprover(
  approver: SafeUser,
  pagination?: QueuePagination,
  employeeId?: string,
): Promise<OutOfficeDetail[]> {
  if (!canApproveOutOfficeRequests(approver)) return [];
  const { scope: pendingScope, params: scopeParams } = getOutOfficeApprovalScope(approver);
  const params: unknown[] = [...scopeParams];

  const sql = `
    SELECT ${OUT_OFFICE_BASE_COLUMNS_SQL}
    ${OUT_OFFICE_FROM_SQL}
    WHERE oo.employee_id != $1
    AND oo.status = 'PENDING'
    AND ${pendingScope}
    ${employeeId ? `AND oo.employee_id = $${params.push(employeeId)}::uuid` : ""}
    ORDER BY oo.request_date ASC, oo.start_time ASC
    ${queueLimitSql(params, pagination)}
  `;

  const res = await query<OutOfficeDetail>(sql, params);
  return res.rows;
}

/**
 * Tổng hợp hàng đợi duyệt ra ngoài. Bọc `cache()` để layout (badge) và trang
 * dùng chung một query trong cùng một lần render.
 */
export const getPendingOutOfficeApprovalSummary = cache(async function getPendingOutOfficeApprovalSummary(
  approver: SafeUser,
): Promise<{ total: number }> {
  const { approvals, params } = pendingOutOfficeQueuesSql(approver);
  if (!approvals) return { total: 0 };
  const result = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total ${approvals}`,
    params,
  );
  const row = result.rows[0];
  return {
    total: Number(row?.total || 0),
  };
});

/** Đếm nhanh hàng đợi ra ngoài để hiển thị badge (dùng chung kết quả với summary). */
export async function getPendingOutOfficeApprovalCount(
  approver: SafeUser,
): Promise<number> {
  return (await getPendingOutOfficeApprovalSummary(approver)).total;
}

/** Hàng đợi các đơn được duyệt, chưa có thời điểm ra, dành cho Bảo vệ. */
export async function getPendingOutOfficeDepartureConfirmations(
  user: SafeUser,
  pagination?: QueuePagination,
): Promise<OutOfficeDetail[]> {
  if (!canConfirmOutOfficeDepartures(user)) return [];
  const params: unknown[] = [user.id];
  const result = await query<OutOfficeDetail>(
    `SELECT ${OUT_OFFICE_BASE_COLUMNS_SQL}
    ${OUT_OFFICE_FROM_SQL}
      WHERE ${DEPARTURE_QUEUE_WHERE_SQL}
      ORDER BY oo.request_date ASC, oo.start_time ASC
      ${queueLimitSql(params, pagination)}`,
    params,
  );
  return result.rows;
}

export const getPendingOutOfficeDepartureConfirmationCount = cache(async function getPendingOutOfficeDepartureConfirmationCount(user: SafeUser): Promise<number> {
  const { departures } = pendingOutOfficeQueuesSql(user);
  if (!departures) return 0;
  const result = await query<{ count: number }>(`SELECT COUNT(*)::int AS count ${departures}`, [user.id]);
  return Number(result.rows[0]?.count || 0);
});

/** Hàng đợi toàn công ty các đơn đã duyệt, chờ xác nhận nhân viên đã về. */
export async function getPendingOutOfficeReturnConfirmations(
  user: SafeUser,
  pagination?: QueuePagination,
): Promise<OutOfficeDetail[]> {
  if (!canConfirmOutOfficeReturns(user)) return [];
  const params: unknown[] = [user.id];
  const sql = `
    SELECT ${OUT_OFFICE_BASE_COLUMNS_SQL},
      oo.return_document_file_name,
      TO_CHAR(oo.actual_return_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_return_at
    ${OUT_OFFICE_FROM_SQL}
    WHERE ${RETURN_QUEUE_WHERE_SQL}
    ORDER BY oo.request_date ASC, oo.start_time ASC
    ${queueLimitSql(params, pagination)}
  `;
  const result = await query<OutOfficeDetail>(sql, params);
  return result.rows;
}

export const getPendingOutOfficeReturnConfirmationCount = cache(async function getPendingOutOfficeReturnConfirmationCount(
  user: SafeUser,
): Promise<number> {
  const { returns } = pendingOutOfficeQueuesSql(user);
  if (!returns) return 0;
  const result = await query<{ count: number }>(`SELECT COUNT(*)::int AS count ${returns}`, [user.id]);
  return Number(result.rows[0]?.count || 0);
});
