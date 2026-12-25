import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { pool } from "@/lib/db/pool";
import { sendPushToUsers } from "@/lib/notifications/push";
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
  const [leaveRows, outOfficeRows, returnConfirmationRows] = await Promise.all([
    pool.query<{ request_id: string; status: string; recipients: string[] }>(
      `SELECT lr.id AS request_id, lr.status, array_agg(DISTINCT recipient.id) AS recipients
         FROM leave_requests lr
         JOIN users applicant ON applicant.id = lr.employee_id
         JOIN users recipient ON recipient.is_active = TRUE AND recipient.employment_status = 'ACTIVE' AND recipient.id <> applicant.id
          -- Cùng quy tắc với notifyLeaveApprovers: người duyệt là manager_id; Giám đốc khi đơn cần cấp 2.
          AND (
            (lr.status = 'APPROVED_BY_LEAD' AND 'DIRECTOR' = ANY(recipient.roles))
            OR (lr.status = 'PENDING' AND (
              recipient.id = applicant.manager_id
              OR (lr.requires_director_approval AND NOT ('DIRECTOR' = ANY(applicant.roles)) AND 'DIRECTOR' = ANY(recipient.roles))
            ))
          )
        WHERE lr.status IN ('PENDING','APPROVED_BY_LEAD') AND lr.updated_at < NOW() - INTERVAL '24 hours'
          AND NOT EXISTS (SELECT 1 FROM reminder_dispatches rd WHERE rd.request_type = 'LEAVE' AND rd.request_id = lr.id AND rd.reminder_date = $1::date)
        GROUP BY lr.id, lr.status ORDER BY MIN(lr.created_at) LIMIT 1000`,
      [date],
    ),
    pool.query<{ request_id: string; recipients: string[] }>(
      `SELECT oo.id AS request_id, array_agg(DISTINCT recipient.id) AS recipients
         FROM out_office_requests oo
         JOIN users applicant ON applicant.id = oo.employee_id
         JOIN users recipient ON recipient.is_active = TRUE AND recipient.employment_status = 'ACTIVE' AND recipient.id <> applicant.id
          -- Cùng quy tắc với notifyOutOfficeApprovers: đơn ra ngoài gán cho manager_id.
          AND recipient.id = applicant.manager_id
        WHERE oo.status = 'PENDING' AND oo.updated_at < NOW() - INTERVAL '24 hours'
          AND NOT EXISTS (SELECT 1 FROM reminder_dispatches rd WHERE rd.request_type = 'OUT_OFFICE' AND rd.request_id = oo.id AND rd.reminder_date = $1::date)
        GROUP BY oo.id ORDER BY MIN(oo.created_at) LIMIT 1000`,
      [date],
    ),
    pool.query<{ request_id: string; recipients: string[] }>(
      `SELECT oo.id AS request_id,
              array_agg(DISTINCT recipient.id) FILTER (WHERE recipient.id IS NOT NULL) AS recipients
         FROM out_office_requests oo
         JOIN users applicant ON applicant.id = oo.employee_id
         LEFT JOIN users recipient
           ON recipient.is_active = TRUE
          AND recipient.employment_status = 'ACTIVE'
          AND recipient.id <> applicant.id
          AND (
            'ACCOUNTANT' = ANY(recipient.roles)
            OR (
              'ACCOUNTANT' = ANY(applicant.roles)
              AND recipient.id = oo.approver_id
              AND recipient.roles && ARRAY['MANAGER', 'DIRECTOR']::character varying(20)[]
              AND (
                SELECT COUNT(*)
                  FROM users accountant
                 WHERE 'ACCOUNTANT' = ANY(accountant.roles)
                   AND accountant.is_active = TRUE
                   AND accountant.employment_status = 'ACTIVE'
              ) = 1
            )
          )
        WHERE oo.status = 'APPROVED'
          AND oo.actual_departure_at IS NOT NULL
          AND oo.updated_at < NOW() - INTERVAL '24 hours'
          AND NOT EXISTS (
            SELECT 1 FROM reminder_dispatches rd
             WHERE rd.request_type = 'OUT_OFFICE'
               AND rd.request_id = oo.id
               AND rd.reminder_date = $1::date
          )
        GROUP BY oo.id
       HAVING COUNT(recipient.id) > 0
        ORDER BY MIN(oo.created_at)
        LIMIT 1000`,
      [date],
    ),
  ]);

  type Reminder = {
    requestType: "LEAVE" | "OUT_OFFICE";
    requestId: string;
    recipients: string[];
    notification: { title: string; body: string; url: string };
  };
  const candidates: Reminder[] = [
    ...leaveRows.rows.map((item) => ({
      requestType: "LEAVE" as const,
      requestId: item.request_id,
      recipients: item.recipients,
      notification: {
        title: "Đơn nghỉ phép đang chờ xử lý",
        body:
          item.status === "APPROVED_BY_LEAD"
            ? "Đơn đã chờ Giám đốc duyệt hơn 24 giờ."
            : "Đơn nghỉ phép đang chờ duyệt hơn 24 giờ.",
        url: `/leave/${item.request_id}`,
      },
    })),
    ...outOfficeRows.rows.map((item) => ({
      requestType: "OUT_OFFICE" as const,
      requestId: item.request_id,
      recipients: item.recipients,
      notification: {
        title: "Đơn ra ngoài đang chờ xử lý",
        body: "Đơn xin ra ngoài đang chờ duyệt hơn 24 giờ.",
        url: `/out-office/${item.request_id}`,
      },
    })),
    ...returnConfirmationRows.rows.map((item) => ({
      requestType: "OUT_OFFICE" as const,
      requestId: item.request_id,
      recipients: item.recipients,
      notification: {
        title: "Đơn ra ngoài chờ xác nhận đã về",
        body: "Đơn đã được duyệt và đang chờ xác nhận nhân viên quay lại hơn 24 giờ.",
        url: `/out-office/${item.request_id}`,
      },
    })),
  ];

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
