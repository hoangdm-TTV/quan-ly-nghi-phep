import "server-only";
import { query } from "@/lib/db/pool";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import { PHOTO_RETENTION_MONTHS } from "./rules";

const TICK_MS = 60 * 60_000;
/** Xóa từng đợt nhỏ để không giữ khóa lâu và không chạm giới hạn 15 giây mỗi câu lệnh. */
const BATCH_SIZE = 200;

/**
 * Xóa ảnh của các ngày chấm đã quá hạn giữ, trả về số ảnh đã xóa. Dòng chấm công vẫn còn (giờ, vị trí, mã ảnh), nên
 * số giờ bị trừ của tháng cũ không đổi và ảnh cũ không dùng lại được. `today` là ngày Việt Nam, YYYY-MM-DD.
 */
export async function deleteExpiredPhotos(today: string): Promise<number> {
  let total = 0;
  for (;;) {
    const { rowCount } = await query(
      `UPDATE hourly_checks SET photo_data = NULL
        WHERE id IN (
          SELECT id FROM hourly_checks
           WHERE photo_data IS NOT NULL AND work_date < $1::date - make_interval(months => $2)
           LIMIT $3
        )`,
      [today, PHOTO_RETENTION_MONTHS, BATCH_SIZE],
    );
    total += rowCount ?? 0;
    if ((rowCount ?? 0) < BATCH_SIZE) return total;
  }
}

declare global {
  var __photoCleanupScheduler: NodeJS.Timeout | undefined;
}

/** Mỗi ngày dọn một lần; lỗi thì giờ sau thử lại. Chạy trùng ở nhiều tiến trình cũng không sao. */
export function startPhotoCleanupScheduler() {
  if (globalThis.__photoCleanupScheduler) return;
  let running = false;
  let finishedDay = "";
  const tick = async () => {
    const today = getVietnamDateOnly(new Date());
    if (running || today === finishedDay) return;
    running = true;
    try {
      const count = await deleteExpiredPhotos(today);
      if (count) console.log(`[Photo Cleanup] Đã xóa ${count} ảnh chấm công quá ${PHOTO_RETENTION_MONTHS} tháng.`);
      finishedDay = today;
    } catch (error) {
      console.error("[Photo Cleanup Error]", error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  };
  // Chạy ngay khi khởi động: máy chủ hay khởi động lại thì vẫn được dọn.
  void tick();
  globalThis.__photoCleanupScheduler = setInterval(tick, TICK_MS);
  globalThis.__photoCleanupScheduler.unref();
}
