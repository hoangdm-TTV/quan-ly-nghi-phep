import "server-only";
import { cache } from "react";
import { query } from "@/lib/db/pool";
import { PHOTO_NOTICE_VERSION } from "./rules";

/** Lúc người đó đồng ý với bản thông báo hiện tại; null nếu chưa đồng ý. */
export const getPhotoConsent = cache(async (userId: string): Promise<Date | null> => {
  const result = await query<{ agreed_at: Date }>(
    "SELECT agreed_at FROM photo_consents WHERE user_id = $1 AND notice_version = $2",
    [userId, PHOTO_NOTICE_VERSION],
  );
  return result.rows[0]?.agreed_at ?? null;
});

export interface PhotoHold {
  user_id: string;
  full_name: string;
  reason: string;
  created_by_name: string | null;
  created_at: Date;
}

/** Những người đang được giữ ảnh vì khiếu nại, mới nhất trước. Nơi gọi phải kiểm tra quyền. */
export async function getPhotoHolds(): Promise<PhotoHold[]> {
  const result = await query<PhotoHold>(
    `SELECT h.user_id, u.full_name, h.reason, a.full_name AS created_by_name, h.created_at
       FROM photo_holds h
       JOIN users u ON u.id = h.user_id
       LEFT JOIN users a ON a.id = h.created_by
      ORDER BY h.created_at DESC, h.user_id`,
  );
  return result.rows;
}

/** Mọi nhân viên, kể cả người đã nghỉ: khiếu nại về lương thường đến sau khi nghỉ việc. Nơi gọi phải kiểm tra quyền. */
export async function getPhotoHoldCandidates(): Promise<Array<{ id: string; full_name: string }>> {
  const result = await query<{ id: string; full_name: string }>(
    `SELECT id, full_name || CASE WHEN is_active AND employment_status = 'ACTIVE' THEN '' ELSE ' (đã nghỉ hoặc bị khóa)' END AS full_name
       FROM users ORDER BY users.full_name, id`,
  );
  return result.rows;
}
