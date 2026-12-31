import "server-only";
import { pool } from "@/lib/db/pool";
import { startDailyJob, vietnamHour } from "@/lib/maintenance/daily-job";
import { createInAppNotificationsBatch } from "@/lib/notifications/in-app";
import { canSendReminders, LAST_REMINDER_HOUR } from "@/lib/notifications/reminder-settings/rules";
import { getReminderSettings } from "@/lib/notifications/reminder-settings/store";
import { getReminderCandidates, type Reminder } from "@/lib/notifications/reminders";
import { sendPushToUsers } from "@/lib/notifications/web-push-service";

/** Gửi theo nhóm nhỏ để không mở quá nhiều kết nối cùng lúc. */
const PUSH_CONCURRENCY = 10;
/** Đủ ngắn để nhắc gần đúng giờ Admin chọn và đổi cài đặt là có hiệu lực ngay. */
const CHECK_EVERY_MS = 5 * 60_000;

/** Giữ chỗ bằng một câu INSERT; đơn đã nhắc trong ngày (lượt trước, cron ngoài) thì bị bỏ qua. */
async function reserve(candidates: Reminder[], date: string): Promise<Reminder[]> {
  const keyOf = (type: string, id: string) => `${type}:${id}`;
  // Một đơn chỉ nhắc một lần mỗi ngày: giữ lần xuất hiện đầu.
  const unique = new Map<string, Reminder>();
  for (const item of candidates) {
    const key = keyOf(item.requestType, item.requestId);
    if (!unique.has(key)) unique.set(key, item);
  }
  if (!unique.size) return [];
  const items = [...unique.values()];
  const reserved = await pool.query<{ request_type: string; request_id: string }>(
    `INSERT INTO reminder_dispatches (request_type, request_id, reminder_date)
     SELECT t.request_type, t.request_id, $3::date
       FROM unnest($1::varchar[], $2::uuid[]) AS t(request_type, request_id)
     ON CONFLICT DO NOTHING
     RETURNING request_type, request_id`,
    [items.map((item) => item.requestType), items.map((item) => item.requestId), date],
  );
  return reserved.rows.flatMap((row) => unique.get(keyOf(row.request_type, row.request_id)) ?? []);
}

/** Nhắc người xử lý các đơn chờ quá 24 giờ, trả về số đơn đã nhắc. Chạy lại trong ngày `date` không nhắc trùng. */
export async function sendDueReminders(date: string): Promise<number> {
  const reminders = await reserve(await getReminderCandidates(date), date);

  await createInAppNotificationsBatch(
    reminders.map((item) => ({ userIds: item.recipients, payload: { ...item.notification, type: "REMINDER" } })),
  ).catch((error) => console.error("[Reminder In-App Error]", error));

  for (let index = 0; index < reminders.length; index += PUSH_CONCURRENCY) {
    const results = await Promise.allSettled(
      reminders.slice(index, index + PUSH_CONCURRENCY).map((item) => sendPushToUsers(item.recipients, item.notification)),
    );
    for (const result of results) {
      if (result.status === "rejected") console.error("[Reminder Push Error]", result.reason);
    }
  }
  return reminders.length;
}

/**
 * App tự nhắc mỗi ngày, không cần cron, theo cài đặt ở /admin/reminders. Không đọc được cài đặt thì báo lỗi rồi thử lại,
 * không nhắc bừa. Máy nào được nhắc: xem `canSendReminders`.
 */
export function startReminderScheduler() {
  if (!canSendReminders()) return;
  const window = { from: 0, until: LAST_REMINDER_HOUR, everyMs: CHECK_EVERY_MS };
  startDailyJob("nhắc đơn chờ quá 24 giờ", window, async (today) => {
    const { enabled, hour } = await getReminderSettings();
    if (!enabled || vietnamHour(new Date()) < hour) return false;
    const count = await sendDueReminders(today);
    console.log(`[Reminder] Đã nhắc ${count} đơn chờ quá 24 giờ.`);
    return true;
  });
}
