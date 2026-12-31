import "server-only";
import { runInBatches } from "@/lib/db/batches";
import { EVIDENCE_PHOTO_MONTHS, ROUTINE_PHOTO_MONTHS } from "@/lib/photos/rules";
import { ON_TIME_MINUTES } from "./rules";

const NOT_HELD = "NOT EXISTS (SELECT 1 FROM photo_holds h WHERE h.user_id = c.user_id)";

/** Ảnh quá hạn giữ lâu nhất thì xóa, dù ngày đó có gì. */
const deleteOldPhotos = (table: "hourly_checks" | "hourly_deleted_checks", today: string) =>
  runInBatches(
    `UPDATE ${table} SET photo_data = NULL
      WHERE id IN (
        SELECT c.id FROM ${table} c
         WHERE c.photo_data IS NOT NULL AND c.work_date < $1::date - make_interval(months => $2) AND ${NOT_HELD}
         LIMIT $3
      )`,
    [today, EVIDENCE_PHOTO_MONTHS],
  );

/**
 * Ngày không có gì để khiếu nại thì xóa sớm hơn: giờ nào phải chấm cũng chấm đúng giờ, Admin không sửa giờ trừ, không xóa
 * lần chấm nào. Không chắc (vd. không còn cài đặt giờ chấm của ngày đó) thì để giữ lâu.
 */
const deleteRoutinePhotos = (today: string) =>
  runInBatches(
    `UPDATE hourly_checks SET photo_data = NULL
      WHERE id IN (
        SELECT c.id
          FROM hourly_checks c
          JOIN (
            SELECT d.user_id, d.work_date
              FROM hourly_checks d
              JOIN hourly_check_members m
                ON m.user_id = d.user_id AND m.starts_on <= d.work_date AND (m.ends_on IS NULL OR m.ends_on >= d.work_date)
             WHERE d.work_date < $1::date - make_interval(months => $2) AND d.work_date >= $1::date - make_interval(months => $3)
             GROUP BY d.user_id, d.work_date, m.required_hours
            HAVING m.required_hours <@ array_agg(d.hour) FILTER (
              WHERE EXTRACT(MINUTE FROM d.taken_at AT TIME ZONE 'Asia/Ho_Chi_Minh') <= ${ON_TIME_MINUTES})
          ) full_day ON full_day.user_id = c.user_id AND full_day.work_date = c.work_date
         WHERE c.photo_data IS NOT NULL AND ${NOT_HELD}
           AND NOT EXISTS (SELECT 1 FROM hourly_check_adjustments a WHERE a.user_id = c.user_id AND a.work_date = c.work_date)
           AND NOT EXISTS (SELECT 1 FROM hourly_deleted_checks x WHERE x.user_id = c.user_id AND x.work_date = c.work_date)
         LIMIT $4
      )`,
    [today, ROUTINE_PHOTO_MONTHS, EVIDENCE_PHOTO_MONTHS],
  );

/**
 * Xóa ảnh chấm công đã quá hạn giữ, trả về số ảnh đã xóa. Dòng chấm công vẫn còn (giờ, vị trí, mã ảnh), nên số giờ bị trừ
 * của tháng cũ không đổi và ảnh cũ không dùng lại được. `today` là ngày Việt Nam, YYYY-MM-DD.
 */
export async function deleteExpiredPhotos(today: string): Promise<number> {
  return (
    (await deleteOldPhotos("hourly_checks", today)) +
    (await deleteOldPhotos("hourly_deleted_checks", today)) +
    (await deleteRoutinePhotos(today))
  );
}
