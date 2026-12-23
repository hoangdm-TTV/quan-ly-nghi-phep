import "server-only";
import { query } from "@/lib/db/pool";

export type InAppNotificationPayload = {
  type?: string;
  title: string;
  body: string;
  url?: string;
};

export async function createInAppNotifications(
  userIds: string[],
  payload: InAppNotificationPayload,
): Promise<void> {
  const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
  if (!uniqueUserIds.length) return;
  await query(
    `INSERT INTO notifications (user_id, type, title, body, url)
     SELECT unnest($1::uuid[]), $2, $3, $4, $5`,
    [
      uniqueUserIds,
      payload.type || "SYSTEM",
      payload.title,
      payload.body,
      payload.url || null,
    ],
  );
}

/**
 * Tạo nhiều nhóm thông báo (mỗi nhóm một nội dung) bằng 1 câu INSERT,
 * dùng cho cron nhắc duyệt thay vì INSERT riêng cho từng đơn.
 */
export async function createInAppNotificationsBatch(
  groups: Array<{ userIds: string[]; payload: InAppNotificationPayload }>,
): Promise<void> {
  const userIds: string[] = [];
  const types: string[] = [];
  const titles: string[] = [];
  const bodies: string[] = [];
  const urls: Array<string | null> = [];
  for (const { userIds: ids, payload } of groups) {
    for (const userId of Array.from(new Set(ids.filter(Boolean)))) {
      userIds.push(userId);
      types.push(payload.type || "SYSTEM");
      titles.push(payload.title);
      bodies.push(payload.body);
      urls.push(payload.url || null);
    }
  }
  if (!userIds.length) return;
  await query(
    `INSERT INTO notifications (user_id, type, title, body, url)
     SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[])`,
    [userIds, types, titles, bodies, urls],
  );
}
