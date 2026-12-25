/** Truy vấn dùng chung của các action nghỉ phép. Luôn chạy trong transaction của nơi gọi. */
import type { PoolClient } from "pg";
import type { LeaveBalance } from "./request-rules";
import {
  APPROVED_LEAVE_STATUSES,
  INACTIVE_LEAVE_STATUSES,
  IN_REVIEW_LEAVE_STATUSES,
} from "./workflow";

/** Xếp hàng các thao tác của cùng một nhân viên để hai lần gửi song song không cùng lọt qua kiểm tra trùng ngày. */
export async function lockEmployeeLeave(
  client: PoolClient,
  employeeId: string,
): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [employeeId]);
}

/** Khoảng ngày của các đơn còn hiệu lực, trừ đơn đang sửa. */
export async function getActiveLeavePeriods(
  client: PoolClient,
  employeeId: string,
  excludeRequestId: string | null = null,
): Promise<{ start_date: string; end_date: string }[]> {
  const result = await client.query<{ start_date: string; end_date: string }>(
    `SELECT start_date::text AS start_date, end_date::text AS end_date
       FROM leave_requests
      WHERE employee_id = $1
        AND status <> ALL($2::varchar[])
        AND ($3::uuid IS NULL OR id <> $3::uuid)`,
    [employeeId, INACTIVE_LEAVE_STATUSES, excludeRequestId],
  );
  return result.rows;
}

/** Hạn mức và số ngày đã dùng/đang chờ trong năm, không tính đơn đang sửa. */
export async function getLeaveBalance(
  client: PoolClient,
  employeeId: string,
  leaveYear: number,
  excludeRequestId: string | null = null,
): Promise<LeaveBalance | undefined> {
  const result = await client.query<LeaveBalance>(
    `SELECT e.entitled_days::float AS entitled_days,
            COALESCE(SUM(lr.duration_days) FILTER (WHERE lr.status = ANY($3::varchar[])), 0)::float AS used_days,
            COALESCE(SUM(lr.duration_days) FILTER (WHERE lr.status = ANY($4::varchar[])), 0)::float AS pending_days
       FROM leave_entitlements e
       LEFT JOIN leave_requests lr
         ON lr.employee_id = e.user_id
        AND EXTRACT(YEAR FROM lr.start_date) = e.leave_year
        AND ($5::uuid IS NULL OR lr.id <> $5::uuid)
      WHERE e.user_id = $1 AND e.leave_year = $2
      GROUP BY e.entitled_days`,
    [
      employeeId,
      leaveYear,
      APPROVED_LEAVE_STATUSES,
      IN_REVIEW_LEAVE_STATUSES,
      excludeRequestId,
    ],
  );
  return result.rows[0];
}

/** Khoá ngoại lệ báo trước còn hạn, chưa dùng của nhân viên cho đúng ngày bắt đầu nghỉ. */
export async function lockNoticeException(
  client: PoolClient,
  employeeId: string,
  startDate: string,
): Promise<string | undefined> {
  const result = await client.query<{ id: string }>(
    `SELECT id
       FROM leave_notice_exceptions
      WHERE employee_id = $1
        AND leave_start_date = $2
        AND used_at IS NULL
        AND expires_at > NOW()
      FOR UPDATE`,
    [employeeId, startDate],
  );
  return result.rows[0]?.id;
}

export async function markNoticeExceptionUsed(
  client: PoolClient,
  exceptionId: string,
  requestId: string,
): Promise<void> {
  await client.query(
    `UPDATE leave_notice_exceptions
        SET used_at = NOW(), used_request_id = $1
      WHERE id = $2 AND used_at IS NULL`,
    [requestId, exceptionId],
  );
}

export type LeaveChangeAction =
  | "CREATED"
  | "UPDATED"
  | "REVISED"
  | "REVISION_REJECTED"
  | "REVISION_CANCELLED"
  | "LEAVE_DOCUMENT_UPLOADED";

export async function recordLeaveChange(
  client: PoolClient,
  change: {
    requestId: string;
    actorId: string;
    action: LeaveChangeAction;
    before?: object;
    after: object;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO request_change_history
       (request_type, request_id, actor_id, action, before_data, after_data)
     VALUES ('LEAVE', $1, $2, $3, $4::jsonb, $5::jsonb)`,
    [
      change.requestId,
      change.actorId,
      change.action,
      change.before ? JSON.stringify(change.before) : null,
      JSON.stringify(change.after),
    ],
  );
}
