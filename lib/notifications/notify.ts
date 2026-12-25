import "server-only";
import { after } from "next/server";
import { createInAppNotifications } from "@/lib/notifications/in-app";
import { LEAVE_RECIPIENTS, OUT_OFFICE_RECIPIENTS } from "@/lib/notifications/recipients";
import { loadLeaveInfo, loadOutOfficeInfo } from "@/lib/notifications/request-info";
import { LEAVE_TEMPLATES, OUT_OFFICE_TEMPLATES } from "@/lib/notifications/templates";
import type {
  EventsOf,
  NotificationDetails,
  NotificationRequestType,
  RecipientTable,
  RequestInfoOf,
  TemplateTable,
} from "@/lib/notifications/types";
import { sendPushToUsers, type PushPayload } from "@/lib/notifications/web-push-service";

/**
 * Gửi một thông báo qua hai kênh; không bao giờ ném lỗi ra ngoài.
 * - In-app (1 câu INSERT): chờ ghi xong, để chuông có thông báo ngay khi action trả về và
 *   không mất nếu server dừng trước khi `after()` kịp chạy.
 * - Web Push (HTTP tới Google/Apple/Mozilla, có thể chậm hoặc treo): đẩy sang `after()`,
 *   chạy sau khi đã trả kết quả cho người dùng.
 * Chỉ gọi được trong một request (Server Action / Route Handler) vì `after()` cần request.
 */
async function deliverNotification(
  recipientIds: string[],
  notification: PushPayload,
  type: string,
): Promise<void> {
  if (!recipientIds.length) return;
  const context = { type, url: notification.url, recipients: recipientIds.length };
  try {
    after(async () => {
      try {
        const dispatch = await sendPushToUsers(recipientIds, notification);
        if (dispatch.failureStatus || dispatch.failureCode) {
          console.warn("[Push Dispatch]", { ...context, ...dispatch });
        }
      } catch (error) {
        console.error("[Push Dispatch Error]", context, error);
      }
    });
  } catch (error) {
    console.error("[Push Schedule Error]", context, error);
  }
  try {
    await createInAppNotifications(recipientIds, { ...notification, type });
  } catch (error) {
    console.error("[In-App Notification Error]", context, error);
  }
}

/**
 * Chờ các thông báo đã khởi chạy song song (gọi SAU khi commit và nhả client). Phần nào lỗi
 * thì ghi log theo tên phần đó, không ảnh hưởng phần khác hay kết quả của action.
 */
export async function settleNotifications(
  requestId: string,
  tasks: Record<string, Promise<void>>,
): Promise<void> {
  const labels = Object.keys(tasks);
  const results = await Promise.allSettled(Object.values(tasks));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error("[Notification Error]", { requestId, part: labels[index] }, result.reason);
    }
  });
}

type NotificationSource<T extends NotificationRequestType> = {
  load: (requestId: string, actorId: string | null) => Promise<RequestInfoOf<T> | null>;
  recipients: RecipientTable<T>;
  templates: TemplateTable<T>;
};

const SOURCES: { [T in NotificationRequestType]: NotificationSource<T> } = {
  LEAVE: {
    load: loadLeaveInfo,
    recipients: LEAVE_RECIPIENTS,
    templates: LEAVE_TEMPLATES,
  },
  OUT_OFFICE: {
    load: loadOutOfficeInfo,
    recipients: OUT_OFFICE_RECIPIENTS,
    templates: OUT_OFFICE_TEMPLATES,
  },
};

/**
 * Gửi thông báo của một sự kiện: đọc đơn → tìm người nhận (recipients.ts) → dựng nội dung
 * (templates.ts) → gửi. Mỗi sự kiện là đúng một nội dung cho một nhóm người nhận.
 * `details.request`: thông tin đơn đã đọc sẵn, dùng khi đơn bị xoá trước lúc gửi.
 */
export async function notify<T extends NotificationRequestType>(
  event: EventsOf<T>,
  requestType: T,
  requestId: string,
  actorId: string | null = null,
  details: NotificationDetails & { request?: RequestInfoOf<T> } = {},
): Promise<void> {
  const source: NotificationSource<T> = SOURCES[requestType];
  const request = details.request ?? (await source.load(requestId, actorId));
  if (!request) return;
  const recipientIds = await source.recipients[event](request, { ...details, actorId });
  if (!recipientIds.length) return;
  const { type, render } = source.templates[event];
  await deliverNotification(recipientIds, render(request, details), type);
}
