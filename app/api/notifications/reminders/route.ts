import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import { sendDueReminders } from "@/lib/notifications/send-reminders";

export const runtime = "nodejs";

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

/** Nhắc đơn chờ quá 24 giờ ngay lúc gọi, cho cron ngoài. App cũng tự nhắc, xem `startReminderScheduler`. */
export async function GET(request: NextRequest) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const date = getVietnamDateOnly();
  return NextResponse.json({ success: true, date, remindersDispatched: await sendDueReminders(date) });
}
