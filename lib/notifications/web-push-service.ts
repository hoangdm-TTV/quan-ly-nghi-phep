import "server-only";
import { createECDH } from "crypto";
import webpush from "web-push";
import { query } from "@/lib/db/pool";

/** Máy tắt hoặc mất mạng thì Google/Apple giữ tin chừng này, có mạng lại là nhận được. */
const PUSH_TTL_SECONDS = 24 * 60 * 60;

export type PushPayload = { title: string; body: string; url: string };
export type PushDispatchResult = {
  sent: number;
  subscriptions: number;
  configured: boolean;
  failureStatus?: number;
  failureCode?: string;
};

function configureWebPush(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;

  const decodeKey = (key: string) =>
    Buffer.from(key.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const curve = createECDH("prime256v1");
  try {
    curve.setPrivateKey(decodeKey(privateKey));
  } catch {
    throw new Error("VAPID_PRIVATE_KEY không hợp lệ.");
  }
  if (!curve.getPublicKey().equals(decodeKey(publicKey))) {
    throw new Error(
      "NEXT_PUBLIC_VAPID_PUBLIC_KEY và VAPID_PRIVATE_KEY không cùng một cặp.",
    );
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:admin@example.com",
    publicKey,
    privateKey,
  );
  return true;
}

/**
 * Chỉ gửi push tới dịch vụ push thật của trình duyệt (https, cổng mặc định).
 * Chặn SSRF: nếu nhận URL tuỳ ý, máy chủ sẽ tự gửi request tới địa chỉ nội bộ.
 */
const PUSH_SERVICE_HOST_SUFFIXES = [
  "fcm.googleapis.com", // Chrome, Edge (mới), Opera, Samsung Internet
  "push.services.mozilla.com", // Firefox
  "notify.windows.com", // Edge cũ / Windows
  "push.apple.com", // Safari (web.push.apple.com)
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || (url.port && url.port !== "443")) return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

export function getVapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
}

/**
 * Gắn thiết bị (endpoint) với `userId`. Endpoint thuộc về TRÌNH DUYỆT, không
 * thuộc về tài khoản: trên máy dùng chung, người đăng nhập sau có cùng endpoint
 * nên ON CONFLICT phải chuyển nó sang họ — nếu giữ chủ cũ, máy sẽ tiếp tục nhận
 * thông báo của người trước. An toàn vì `userId` luôn là người đang đăng nhập
 * (lấy từ session ở API subscription), KHÔNG BAO GIỜ lấy từ dữ liệu client gửi.
 */
export async function savePushSubscription(
  userId: string,
  subscription: webpush.PushSubscription,
): Promise<void> {
  await query(
    `INSERT INTO push_subscriptions (user_id, endpoint, subscription)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (endpoint) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           subscription = EXCLUDED.subscription,
           updated_at = NOW()`,
    [userId, subscription.endpoint, JSON.stringify(subscription)],
  );
}

export async function removePushSubscription(
  userId: string,
  endpoint: string,
): Promise<void> {
  await query(
    "DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2",
    [userId, endpoint],
  );
}

export async function sendPushToUsers(
  userIds: string[],
  payload: PushPayload,
): Promise<PushDispatchResult> {
  if (!userIds.length) return { sent: 0, subscriptions: 0, configured: false };
  if (!configureWebPush())
    return { sent: 0, subscriptions: 0, configured: false };

  const subscriptions = await query<{
    id: string;
    subscription: webpush.PushSubscription;
  }>(
    `SELECT id, subscription FROM push_subscriptions WHERE user_id = ANY($1::uuid[])`,
    [userIds],
  );
  const serialized = JSON.stringify(payload);
  let delivered = 0;
  let failureStatus: number | undefined;
  let failureCode: string | undefined;
  await Promise.all(
    subscriptions.rows.map(async ({ id, subscription }) => {
      // Dòng cũ lưu trước khi có kiểm tra endpoint: bỏ qua và xoá.
      if (!isAllowedPushEndpoint(subscription.endpoint)) {
        await query("DELETE FROM push_subscriptions WHERE id = $1", [id]).catch(
          () => undefined,
        );
        return;
      }
      try {
        await webpush.sendNotification(subscription, serialized, {
          TTL: PUSH_TTL_SECONDS,
        });
        delivered += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        const code = (error as { code?: string }).code;
        failureStatus ||= statusCode;
        failureCode ||= code;
        if (statusCode === 404 || statusCode === 410) {
          await query("DELETE FROM push_subscriptions WHERE id = $1", [
            id,
          ]).catch(() => undefined);
        } else {
          console.error("[Push Notification Error]", { statusCode, code });
        }
      }
    }),
  );
  return {
    sent: delivered,
    subscriptions: subscriptions.rows.length,
    configured: true,
    failureStatus,
    failureCode,
  };
}

