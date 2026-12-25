/** Dùng chung cho huỷ và đổi đơn về sớm đã duyệt. */
import type { PoolClient } from "pg";
import { canChangeApprovedEarlyDeparture } from "./workflow";

export const EARLY_DEPARTURE_LOCKED_ERROR =
  "Chỉ đổi/hủy được đơn về sớm đã duyệt của chính bạn, khi Bảo vệ chưa xác nhận rời công ty.";

type EarlyDepartureRow = {
  employee_id: string;
  status: string;
  request_kind: string;
  actual_departure_at: Date | null;
  start_time: string;
  end_time: string;
  estimated_hours: number;
};

/** Khoá đơn về sớm mà người dùng còn được đổi/hủy; undefined nếu không được. */
export async function lockChangeableEarlyDeparture(
  client: PoolClient,
  requestId: string,
  userId: string,
): Promise<EarlyDepartureRow | undefined> {
  const result = await client.query<EarlyDepartureRow>(
    `SELECT employee_id, status, request_kind, actual_departure_at,
            TO_CHAR(start_time, 'HH24:MI') AS start_time, TO_CHAR(end_time, 'HH24:MI') AS end_time,
            estimated_hours::float AS estimated_hours
       FROM out_office_requests WHERE id = $1 FOR UPDATE`,
    [requestId],
  );
  const current = result.rows[0];
  return current && canChangeApprovedEarlyDeparture(userId, current) ? current : undefined;
}
