/** Next.js gọi một lần khi máy chủ khởi động. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startTimesheetScheduler } = await import("@/lib/timesheet/scheduler");
    startTimesheetScheduler();
    const { startBehaviorScheduler } = await import("@/lib/behavior/monthly-summary");
    startBehaviorScheduler();
    const { startPhotoCleanupScheduler } = await import("@/lib/hourly-checks/photo-cleanup");
    startPhotoCleanupScheduler();
    // Tắt mặc định: biên dịch sẵn 30 trang làm máy chủ dev chậm ~40 giây đầu và sau mỗi lần sửa file.
    if (process.env.NODE_ENV === "development" && process.env.DEV_WARM_UP === "1") {
      const { warmUpDevPages } = await import("@/lib/dev/warm-up");
      warmUpDevPages();
    }
  }
}
