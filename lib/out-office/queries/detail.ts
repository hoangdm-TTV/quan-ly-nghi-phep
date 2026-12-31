import { query } from "@/lib/db/pool";
import { OUT_OFFICE_FROM_SQL, OUT_OFFICE_TRACKED_COLUMNS_SQL } from "./select";
import type { OutOfficeApprovalRecord, OutOfficeDetail } from "./types";

/**
 * Lấy chi tiết đơn ra ngoài theo ID
 */
export async function getOutOfficeRequestById(
  id: string,
): Promise<OutOfficeDetail | null> {
  const sql = `
    SELECT ${OUT_OFFICE_TRACKED_COLUMNS_SQL},
      dep.full_name AS departure_confirmer_name,
      oo.return_method,
      (oo.return_photo_data IS NOT NULL) AS has_return_photo,
      TO_CHAR(oo.return_photo_taken_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS return_photo_taken_at,
      oo.return_photo_time_source,
      ROUND(EXTRACT(EPOCH FROM (oo.actual_return_at - oo.return_photo_taken_at)) / 60)::int AS return_photo_gap_minutes,
      (oo.return_photo_taken_at < oo.actual_departure_at) AS return_photo_before_departure
    ${OUT_OFFICE_FROM_SQL}
    LEFT JOIN users dep ON oo.departure_confirmed_by = dep.id
    WHERE oo.id = $1
    LIMIT 1
  `;
  const res = await query<OutOfficeDetail>(sql, [id]);
  return res.rows[0] || null;
}

/**
 * Lấy lịch sử phê duyệt của đơn ra ngoài
 */
export async function getOutOfficeApprovalHistory(
  requestId: string,
): Promise<OutOfficeApprovalRecord[]> {
  const sql = `
    SELECT 
      ah.id,
      ah.request_id,
      ah.approver_id,
      u.full_name AS approver_name,
      u.role AS approver_role,
      ah.action,
      ah.comment,
      ah.created_at
    FROM approval_history ah
    JOIN users u ON ah.approver_id = u.id
    WHERE ah.request_id = $1 AND ah.request_type = 'OUT_OFFICE'
    ORDER BY ah.created_at ASC
  `;
  const res = await query<OutOfficeApprovalRecord>(sql, [requestId]);
  return res.rows;
}
