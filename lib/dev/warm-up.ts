/**
 * API mà mọi trang đều gọi, các trang trong menu, rồi các trang chi tiết hay mở. Thiếu một đường
 * dẫn thì lần đầu gọi tới nó phải biên dịch vài giây và các request khác cũng phải chờ theo.
 * Chưa đăng nhập nên chỉ nhận về 307/401/405; "warm-up" là id giả, không đọc tới DB.
 */
const PATHS = [
  "/login",
  "/",
  "/api/updates",
  "/api/notifications",
  "/api/notifications/subscription",
  "/api/profile/avatar",
  "/manifest.webmanifest",
  "/timesheet/mine",
  "/timesheet/company",
  "/timesheet/attendance",
  "/timesheet/payroll",
  "/timesheet/import",
  "/timesheet/sheets",
  "/leave",
  "/leave/new",
  "/out-office",
  "/out-office/new",
  "/approvals/leave",
  "/approvals/leave/exceptions",
  "/approvals/out-office",
  "/approvals/out-office/departures",
  "/approvals/out-office/returns",
  "/reports",
  "/holidays",
  "/employees",
  "/profile",
  "/admin/hr",
  "/admin/ai-monitor",
  "/admin/reminders",
  "/admin/usage",
  "/admin/behavior",
  "/admin/behavior/warm-up",
  "/admin/behavior/settings",
  "/timesheet/row/warm-up",
  "/timesheet/attendance/warm-up",
  "/leave/warm-up",
  "/out-office/warm-up",
  "/dashboard/details",
  "/api/profile/signature",
];

const START_AFTER_MS = 1_000;

/**
 * Chỉ dùng khi `npm run dev` với DEV_WARM_UP=1: gọi lần lượt từng trang để Next biên dịch sẵn, nếu không lần
 * bấm menu đầu tiên phải chờ vài giây. Bản production đã biên dịch từ lúc build.
 */
export function warmUpDevPages() {
  const port = process.env.PORT;
  if (!port) return;
  setTimeout(async () => {
    const start = Date.now();
    for (const path of PATHS) {
      try {
        const response = await fetch(`http://localhost:${port}${path}`, { redirect: "manual", cache: "no-store" });
        await response.arrayBuffer();
      } catch {
        return; // Máy chủ vừa tắt hoặc đang khởi động lại.
      }
    }
    console.log(`[Dev] Đã biên dịch sẵn ${PATHS.length} trang trong ${Math.round((Date.now() - start) / 1000)}s`);
  }, START_AFTER_MS).unref();
}
