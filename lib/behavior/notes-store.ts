import "server-only";
import { query } from "@/lib/db/pool";

/** Chỉ Admin được đọc/ghi: nơi gọi phải kiểm tra `canManageHr` trước. */

export type BehaviorNote = {
  id: string;
  talked_on: string;
  reason: string;
  review_on: string | null;
  is_reviewed: boolean;
  created_by_name: string | null;
};

export async function getEmployeeNotes(userId: string): Promise<BehaviorNote[]> {
  const result = await query<BehaviorNote>(
    `SELECT n.id, n.talked_on::text AS talked_on, n.reason, n.review_on::text AS review_on,
            n.reviewed_at IS NOT NULL AS is_reviewed, a.full_name AS created_by_name
       FROM behavior_notes n LEFT JOIN users a ON a.id = n.created_by
      WHERE n.user_id = $1
      ORDER BY n.talked_on DESC, n.created_at DESC`,
    [userId],
  );
  return result.rows;
}

export async function addNote(
  note: { userId: string; talkedOn: string; reason: string; reviewOn: string | null },
  actorId: string,
): Promise<boolean> {
  const result = await query(
    `INSERT INTO behavior_notes (user_id, talked_on, reason, review_on, created_by)
     SELECT id, $2::date, $3, $4::date, $5 FROM users WHERE id = $1`,
    [note.userId, note.talkedOn, note.reason, note.reviewOn, actorId],
  );
  return Boolean(result.rowCount);
}

/** Trả về nhân viên của ghi chú; null nếu ghi chú không còn. */
export async function markNoteReviewed(id: string): Promise<string | null> {
  const result = await query<{ user_id: string }>(
    "UPDATE behavior_notes SET reviewed_at = COALESCE(reviewed_at, NOW()) WHERE id = $1 RETURNING user_id",
    [id],
  );
  return result.rows[0]?.user_id ?? null;
}

export async function deleteNote(id: string): Promise<string | null> {
  const result = await query<{ user_id: string }>("DELETE FROM behavior_notes WHERE id = $1 RETURNING user_id", [id]);
  return result.rows[0]?.user_id ?? null;
}

export type DueReview = { user_id: string; full_name: string; review_on: string };

/** Người đã tới ngày hẹn xem lại mà chưa xem, hẹn lâu nhất trước. */
export async function getDueReviews(today: string): Promise<DueReview[]> {
  const result = await query<DueReview>(
    `SELECT n.user_id, u.full_name, MIN(n.review_on)::text AS review_on
       FROM behavior_notes n JOIN users u ON u.id = n.user_id
      WHERE n.reviewed_at IS NULL AND n.review_on <= $1::date AND u.is_active
      GROUP BY n.user_id, u.full_name
      ORDER BY MIN(n.review_on), u.full_name`,
    [today],
  );
  return result.rows;
}

/** Ngày trao đổi gần nhất của từng người, cho file Excel. */
export async function getLastTalkDays(): Promise<Map<string, string>> {
  const result = await query<{ user_id: string; day: string }>(
    "SELECT user_id, MAX(talked_on)::text AS day FROM behavior_notes GROUP BY user_id",
  );
  return new Map(result.rows.map(({ user_id, day }) => [user_id, day]));
}
