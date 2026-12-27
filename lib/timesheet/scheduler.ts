import "server-only";
import { runScheduledTimesheetSync } from "./sync";

const TICK_MS = 60_000;

declare global {
  var __timesheetScheduler: NodeJS.Timeout | undefined;
}

/** Mỗi phút kiểm tra đã tới giờ đồng bộ chưa (giờ do cài đặt trong bảng timesheet_sync). */
export function startTimesheetScheduler() {
  if (globalThis.__timesheetScheduler) return;
  let running = false;
  globalThis.__timesheetScheduler = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await runScheduledTimesheetSync();
    } catch (error) {
      console.error("[Timesheet Scheduler Error]", error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  }, TICK_MS);
  globalThis.__timesheetScheduler.unref();
}
