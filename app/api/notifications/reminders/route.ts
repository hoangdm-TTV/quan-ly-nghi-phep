import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { pool } from "@/lib/db/pool";
import { getReminderCandidates } from "@/lib/notifications/reminders";
import { sendPushToUsers } from "@/lib/notifications/web-push-service";
import { createInAppNotificationsBatch } from "@/lib/notifications/in-app";
import { cleanupExpiredSessions } from "@/lib/auth/session";

export const runtime = "nodejs";

function localDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parts;
}

function sha256(value: string) {
  return createHash("sha256").update(value).digest();
}

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const token =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!secret || !token) return false;
  // Băm về cùng 32 byte trước khi so sánh: timingSafeEqual cần hai buffer cùng
  // độ dài, còn kiểm tra độ dài trước thì làm lộ độ dài của CRON_SECRET.
  return timingSafeEqual(sha256(secret), sha256(token));
}

export async function GET(request: NextRequest) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Route cron chạy định kỳ nên dọn luôn session hết hạn để bảng không phình.
  await cleanupExpiredSessions().catch((error) =>
    console.error("[Session Cleanup Error]", error),
  );
  const date = localDate();
  const candidates = await getReminderCandidates(date);

  // Một đơn chỉ nhắc một lần/ngày: giữ lần xuất hiện đầu (như vòng lặp cũ).
  const seen = new Set<string>();
  const unique = candidates.filter((item) => {
    const key = `${item.requestType}:${item.requestId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Giữ chỗ cho mọi đơn bằng 1 câu INSERT; đơn đã được lượt cron khác giữ
  // (ON CONFLICT) thì không có trong RETURNING và bị bỏ qua.
  const reservedKeys = new Set<string>();
  if (unique.length) {
    const reservation = await pool.query<{
      request_type: string;
      request_id: string;
    }>(
      `INSERT INTO reminder_dispatches (request_type, request_id, reminder_date)
       SELECT t.request_type, t.request_id, $3::date
         FROM unnest($1::varchar[], $2::uuid[]) AS t(request_type, request_id)
       ON CONFLICT DO NOTHING
       RETURNING request_type, request_id`,
      [
        unique.map((item) => item.requestType),
        unique.map((item) => item.requestId),
        date,
      ],
    );
    for (const row of reservation.rows) {
      reservedKeys.add(`${row.request_type}:${row.request_id}`);
    }
  }
  const reminders = unique.filter((item) =>
    reservedKeys.has(`${item.requestType}:${item.requestId}`),
  );

  // Thông báo trong ứng dụng: 1 câu INSERT cho tất cả.
  await createInAppNotificationsBatch(
    reminders.map((item) => ({
      userIds: item.recipients,
      payload: { ...item.notification, type: "REMINDER" },
    })),
  ).catch((error) => console.error("[Reminder In-App Error]", error));

  // Push: gửi song song theo nhóm nhỏ để không mở quá nhiều kết nối cùng lúc.
  const PUSH_CONCURRENCY = 10;
  for (let index = 0; index < reminders.length; index += PUSH_CONCURRENCY) {
    const chunk = reminders.slice(index, index + PUSH_CONCURRENCY);
    const results = await Promise.allSettled(
      chunk.map((item) => sendPushToUsers(item.recipients, item.notification)),
    );
    for (const result of results) {
      if (result.status === "rejected") {
        console.error("[Reminder Push Error]", result.reason);
      }
    }
  }
  const dispatched = reminders.length;

  return NextResponse.json({
    success: true,
    date,
    remindersDispatched: dispatched,
  });
}
