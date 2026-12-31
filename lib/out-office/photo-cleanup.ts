import "server-only";
import { runInBatches } from "@/lib/db/batches";
import { EVIDENCE_PHOTO_MONTHS } from "@/lib/photos/rules";

/**
 * Xóa ảnh Timemark lúc về đã quá hạn giữ, trả về số ảnh đã xóa. Giờ chụp đọc từ ảnh vẫn còn trong đơn, nên giờ về, tăng ca
 * và báo cáo không đổi. `today` là ngày Việt Nam, YYYY-MM-DD.
 */
export async function deleteExpiredReturnPhotos(today: string): Promise<number> {
  return runInBatches(
    `UPDATE out_office_requests SET return_photo_data = NULL
      WHERE id IN (
        SELECT o.id FROM out_office_requests o
         WHERE o.return_photo_data IS NOT NULL
           AND (o.actual_return_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < $1::date - make_interval(months => $2)
           AND NOT EXISTS (SELECT 1 FROM photo_holds h WHERE h.user_id = o.employee_id)
         LIMIT $3
      )`,
    [today, EVIDENCE_PHOTO_MONTHS],
  );
}
