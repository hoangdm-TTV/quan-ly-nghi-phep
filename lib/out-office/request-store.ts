/** Truy vấn dùng chung của các action ra ngoài. Luôn chạy trong transaction của nơi gọi. */
import type { PoolClient } from "pg";
import { getSafeUserById } from "@/lib/db/queries/users";
import type { SafeUser } from "@/lib/types/user";
import type {
  OutOfficeReasonType,
  OutOfficeRequestKind,
  OutOfficeStatus,
} from "./workflow";

/** Xếp hàng các thao tác của cùng một nhân viên để hai lần gửi song song không cùng lọt qua kiểm tra trùng giờ. */
export async function lockEmployeeOutOffice(
  client: PoolClient,
  employeeId: string,
): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [employeeId]);
}

export type EditableOutOffice = {
  id: string;
  employee_id: string;
  status: OutOfficeStatus;
  request_kind: OutOfficeRequestKind;
  request_date: string;
  start_time: string;
  end_time: string;
  estimated_hours: number;
  reason_type: OutOfficeReasonType;
  reason: string | null;
};

/** Khoá đơn đang chờ duyệt của chính người dùng; undefined nếu không phải. */
export async function lockOwnPendingRequest(
  client: PoolClient,
  requestId: string,
  userId: string,
): Promise<EditableOutOffice | undefined> {
  const result = await client.query<EditableOutOffice>(
    `SELECT id, employee_id, status, request_kind, request_date::text AS request_date,
            TO_CHAR(start_time, 'HH24:MI') AS start_time, TO_CHAR(end_time, 'HH24:MI') AS end_time,
            estimated_hours::float AS estimated_hours, reason_type, reason
       FROM out_office_requests WHERE id = $1 FOR UPDATE`,
    [requestId],
  );
  const current = result.rows[0];
  return current?.employee_id === userId && current.status === "PENDING"
    ? current
    : undefined;
}

/** Khoá đơn (chống hai người xử lý cùng lúc) và đọc người nộp để xét thẩm quyền duyệt/từ chối. */
export async function lockOutOfficeForReview(
  client: PoolClient,
  requestId: string,
): Promise<{ error: string } | { status: OutOfficeStatus; applicant: SafeUser }> {
  const result = await client.query<{ employee_id: string; status: OutOfficeStatus }>(
    "SELECT employee_id, status FROM out_office_requests WHERE id = $1 FOR UPDATE",
    [requestId],
  );
  const request = result.rows[0];
  if (!request) return { error: "Không tìm thấy đơn xin ra ngoài." };
  const applicant = await getSafeUserById(request.employee_id, client);
  if (!applicant) return { error: "Không tìm thấy thông tin nhân viên tạo đơn." };
  return { status: request.status, applicant };
}

/** Có đơn còn hiệu lực nào giao với khung giờ này không, trừ đơn đang sửa. */
export async function hasOverlappingOutOffice(
  client: PoolClient,
  employeeId: string,
  period: { requestDate: string; startTime: string; endTime: string },
  excludeRequestId: string | null = null,
): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM out_office_requests
      WHERE employee_id = $1
        AND request_date = $2
        AND status NOT IN ('REJECTED', 'CANCELLED')
        AND start_time < $3
        AND end_time > $4
        AND ($5::uuid IS NULL OR id <> $5::uuid)
      LIMIT 1`,
    [employeeId, period.requestDate, period.endTime, period.startTime, excludeRequestId],
  );
  return Boolean(result.rowCount);
}

/** Chuyển đơn sang "Đã hủy" (không xoá) và ghi ai huỷ, lý do. */
export async function markOutOfficeCancelled(
  client: PoolClient,
  cancellation: {
    requestId: string;
    actorId: string;
    previousStatus: string;
    cancelReason: string;
  },
): Promise<void> {
  const { requestId, actorId, previousStatus, cancelReason } = cancellation;
  await client.query(
    "UPDATE out_office_requests SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1",
    [requestId],
  );
  await recordOutOfficeChange(client, {
    requestId,
    actorId,
    action: "CANCELLED",
    before: { status: previousStatus },
    after: { status: "CANCELLED", cancel_reason: cancelReason },
  });
}

export async function recordOutOfficeChange(
  client: PoolClient,
  change: {
    requestId: string;
    actorId: string;
    action: "CREATED" | "UPDATED" | "CANCELLED";
    before?: object;
    after: object;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO request_change_history
       (request_type, request_id, actor_id, action, before_data, after_data)
     VALUES ('OUT_OFFICE', $1, $2, $3, $4::jsonb, $5::jsonb)`,
    [
      change.requestId,
      change.actorId,
      change.action,
      change.before ? JSON.stringify(change.before) : null,
      JSON.stringify(change.after),
    ],
  );
}

export async function recordOutOfficeApprovalHistory(
  client: PoolClient,
  entry: {
    requestId: string;
    approverId: string;
    action: string;
    comment: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO approval_history (request_type, request_id, approver_id, action, comment)
     VALUES ('OUT_OFFICE', $1, $2, $3, $4)`,
    [entry.requestId, entry.approverId, entry.action, entry.comment],
  );
}
