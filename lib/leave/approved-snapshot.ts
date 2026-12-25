import type { PoolClient } from "pg";
import {
  restoreRequestSignatures,
  type SignatureSnapshot,
} from "@/lib/signatures/server";
import type { LeaveStatus } from "./workflow";

/** Bản đã duyệt được lưu lại khi đơn gửi cập nhật, để khôi phục nếu cần. */
export type LeaveApprovedSnapshot = {
  status: LeaveStatus;
  approver_id: string | null;
  start_date: string;
  end_date: string;
  duration_days: number;
  day_part: string;
  start_day_part: string;
  end_day_part: string;
  requires_director_approval: boolean;
  contact_phone: string | null;
  reason: string;
  signatures: SignatureSnapshot[];
};

export async function restoreApprovedLeaveSnapshot(
  client: PoolClient,
  requestId: string,
  snapshot: LeaveApprovedSnapshot,
): Promise<void> {
  await client.query(
    `UPDATE leave_requests
        SET status = $1, approver_id = $2, start_date = $3, end_date = $4,
            duration_days = $5, day_part = $6, start_day_part = $7, end_day_part = $8,
            requires_director_approval = $9, contact_phone = $10, reason = $11,
            rejection_reason = NULL, approved_snapshot = NULL, updated_at = NOW()
      WHERE id = $12`,
    [
      snapshot.status,
      snapshot.approver_id,
      snapshot.start_date,
      snapshot.end_date,
      snapshot.duration_days,
      snapshot.day_part,
      snapshot.start_day_part,
      snapshot.end_day_part,
      snapshot.requires_director_approval,
      snapshot.contact_phone,
      snapshot.reason,
      requestId,
    ],
  );
  await restoreRequestSignatures(client, "LEAVE", requestId, snapshot.signatures);
}

/** Phần thông tin đơn ghi vào lịch sử (không kèm chữ ký). */
export function leaveSnapshotDetails(snapshot: LeaveApprovedSnapshot) {
  const { signatures: _signatures, ...details } = snapshot;
  return details;
}
