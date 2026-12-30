import "server-only";
import { query } from "@/lib/db/pool";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import { sendPushToUsers } from "@/lib/notifications/web-push-service";
import { monthLabel } from "@/lib/timesheet/month";
import { behaviorRange, parseBehaviorSelection, shiftMonth } from "./period";
import { getAttendanceCoverage, getBehaviorEmployees, getSignalSummaries } from "./queries";
import { getBehaviorSettings } from "./settings-store";
import { levelChanges } from "./staff-list";

const TICK_MS = 60_000;
/** Gửi từ 8 giờ sáng ngày 1. Máy chủ tắt đúng lúc đó thì gửi bù trong tuần đầu tháng. */
const SEND_FROM_HOUR = 8;
const LAST_SEND_DAY = 7;
const MAX_NAMES = 5;

const listNames = (people: Array<{ full_name: string }>) =>
  people.slice(0, MAX_NAMES).map(({ full_name }) => full_name).join(", ") +
  (people.length > MAX_NAMES ? ` và ${people.length - MAX_NAMES} người khác` : "");

/** Tháng (YYYY-MM) cần gửi tóm tắt lúc này; null nếu chưa tới giờ hoặc đã quá hạn gửi bù. */
export function summaryMonthDue(now: Date): string | null {
  const today = getVietnamDateOnly(now);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  const day = Number(today.slice(8));
  if (day > LAST_SEND_DAY || (day === 1 && hour < SEND_FROM_HOUR)) return null;
  return shiftMonth(today.slice(0, 7), -1);
}

/**
 * Gửi tóm tắt tháng trước cho mọi Admin, mỗi tháng đúng một lần dù chạy ở nhiều tiến trình:
 * giữ chỗ và ghi thông báo trong cùng một câu lệnh. Trả về false nếu tháng này không phải gửi nữa.
 */
export async function sendMonthlySummary(month: string, today: string): Promise<boolean> {
  const settings = await getBehaviorSettings();
  if (!settings.monthlySummary) return false;
  const sent = await query("SELECT 1 FROM behavior_monthly_summaries WHERE month = $1::date", [`${month}-01`]);
  if (sent.rowCount) return false;

  const selection = parseBehaviorSelection({ view: "month", month }, today);
  const range = behaviorRange(selection, today);
  const [employees, { current, previous }, coverage] = await Promise.all([
    getBehaviorEmployees(),
    getSignalSummaries(range, settings),
    getAttendanceCoverage(range),
  ]);
  const { newlyAttention, improved } = levelChanges(employees, current, previous);
  const title = `Đánh giá hành vi ${monthLabel(month).toLocaleLowerCase("vi")}`;
  const url = `/admin/behavior?view=month&month=${month}`;
  const body = [
    newlyAttention.length
      ? `${newlyAttention.length} người mới lên mức Cần chú ý: ${listNames(newlyAttention)}.`
      : "Không có ai mới lên mức Cần chú ý.",
    improved.length ? `${improved.length} người cải thiện: ${listNames(improved)}.` : "",
    coverage.current && !coverage.previous
      ? "Tháng trước đó chưa có giờ chấm công nên số so sánh chỉ để tham khảo."
      : "",
  ].filter(Boolean).join(" ");

  const claimed = await query<{ user_id: string }>(
    `WITH claimed AS (
       INSERT INTO behavior_monthly_summaries (month) VALUES ($1::date) ON CONFLICT DO NOTHING RETURNING month
     )
     INSERT INTO notifications (user_id, type, title, body, url)
     SELECT u.id, 'BEHAVIOR_SUMMARY', $2, $3, $4
       FROM claimed CROSS JOIN users u
      WHERE 'ADMIN' = ANY(u.roles) AND u.is_active
     RETURNING user_id`,
    [`${month}-01`, title, body, url],
  );
  if (!claimed.rows.length) return false;
  // Thông báo đẩy hiện cả trên màn hình khóa: chỉ ghi số người, không ghi tên.
  await sendPushToUsers(claimed.rows.map(({ user_id }) => user_id), {
    title,
    body: `${newlyAttention.length} người mới lên mức Cần chú ý, ${improved.length} người cải thiện. Bấm để xem.`,
    url,
  });
  return true;
}

declare global {
  var __behaviorScheduler: NodeJS.Timeout | undefined;
}

/** Mỗi phút xem đã tới lúc gửi chưa; cả tháng chỉ truy vấn trong tuần đầu, và một lần khi đã xong. */
export function startBehaviorScheduler() {
  if (globalThis.__behaviorScheduler) return;
  let running = false;
  let finishedMonth = "";
  globalThis.__behaviorScheduler = setInterval(async () => {
    const now = new Date();
    const month = summaryMonthDue(now);
    if (running || !month || month === finishedMonth) return;
    running = true;
    try {
      await sendMonthlySummary(month, getVietnamDateOnly(now));
      finishedMonth = month;
    } catch (error) {
      console.error("[Behavior Summary Error]", error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  }, TICK_MS);
  globalThis.__behaviorScheduler.unref();
}
