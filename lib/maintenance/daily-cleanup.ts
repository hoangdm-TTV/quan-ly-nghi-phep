import "server-only";
import { purgeOldActivityDays } from "@/lib/activity/store";
import { purgeOldLogs } from "@/lib/assistant/monitor-queries";
import { cleanupExpiredSessions } from "@/lib/auth/session";
import { deleteExpiredPhotos } from "@/lib/hourly-checks/photo-cleanup";
import { purgeOldNotifications } from "@/lib/notifications/in-app";
import { deleteExpiredReturnPhotos } from "@/lib/out-office/photo-cleanup";
import { purgeOldUsageEvents } from "@/lib/usage/store";
import { startDailyJob } from "./daily-job";

const TASKS: Array<{ name: string; run: (today: string) => Promise<number> }> = [
  { name: "ảnh chấm công theo giờ", run: deleteExpiredPhotos },
  { name: "ảnh xác nhận đã về", run: deleteExpiredReturnPhotos },
  { name: "thông báo", run: purgeOldNotifications },
  { name: "nhật ký trợ lý AI", run: purgeOldLogs },
  { name: "số liệu gửi đơn", run: purgeOldUsageEvents },
  { name: "số liệu dùng app", run: purgeOldActivityDays },
  { name: "phiên đăng nhập hết hạn", run: cleanupExpiredSessions },
];

/** Dọn mọi loại dữ liệu quá hạn giữ. Một loại lỗi thì các loại khác vẫn dọn; trả về false để lần sau dọn lại. */
export async function runDailyCleanup(today: string): Promise<boolean> {
  let isDone = true;
  for (const { name, run } of TASKS) {
    try {
      const count = await run(today);
      if (count) console.log(`[Daily Cleanup] ${name}: đã dọn ${count} dòng.`);
    } catch (error) {
      isDone = false;
      console.error(`[Daily Cleanup Error] ${name}:`, error instanceof Error ? error.message : error);
    }
  }
  return isDone;
}

export function startDailyCleanupScheduler() {
  startDailyJob("dọn dữ liệu quá hạn", { from: 0, until: 24 }, runDailyCleanup);
}
