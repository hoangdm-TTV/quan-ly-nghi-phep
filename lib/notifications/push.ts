import "server-only";
import { createECDH } from "crypto";
import webpush from "web-push";
import { query } from "@/lib/db/pool";
import { formatLeavePeriod } from "@/lib/leave/day-part";
import { createInAppNotifications } from "@/lib/notifications/in-app";
import { formatIsoDateVN, formatIsoDateRangeVN } from "@/lib/date-time";

type PushPayload = { title: string; body: string; url: string };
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
          TTL: 60 * 60,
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

export async function notifyLeaveApprovers(requestId: string): Promise<void> {
  const requestResult = await query<{
    employee_id: string;
    employee_roles: string[];
    manager_id: string | null;
    status: string;
    requires_director_approval: boolean;
    is_revision: boolean;
  }>(
    `SELECT lr.employee_id, u.roles AS employee_roles, u.manager_id, lr.status,
            lr.requires_director_approval,
            (lr.approved_snapshot IS NOT NULL) AS is_revision
       FROM leave_requests lr JOIN users u ON u.id = lr.employee_id WHERE lr.id = $1`,
    [requestId],
  );
  const request = requestResult.rows[0];
  if (!request) return;

  let recipientIds: string[] = [];
  let notification: { title: string; body: string; url: string };
  if (request.status === "APPROVED_BY_LEAD") {
    const approvers = await query<{ id: string }>(
      `SELECT id FROM users
        WHERE 'DIRECTOR' = ANY(roles) AND is_active = TRUE
          AND employment_status = 'ACTIVE'`,
    );
    notification = {
      title: "Đơn nghỉ phép chờ Giám đốc duyệt",
      body: "Trưởng phòng đã duyệt cấp 1; đơn nghỉ phép cần Giám đốc duyệt cấp cuối.",
      url: `/leave/${requestId}`,
    };
    recipientIds = approvers.rows
      .map(({ id }) => id)
      .filter((id) => id !== request.employee_id);
  } else {
    const managerApprovers = request.manager_id && request.manager_id !== request.employee_id
      ? await query<{ id: string }>(
          `SELECT id FROM users WHERE id = $1 AND is_active = TRUE AND employment_status = 'ACTIVE'`,
          [request.manager_id],
        )
      : { rows: [] as Array<{ id: string }> };
    recipientIds = managerApprovers.rows.map(({ id }) => id);

    if (
      request.status === "PENDING" &&
      request.requires_director_approval &&
      !request.employee_roles.includes("DIRECTOR")
    ) {
      const directors = await query<{ id: string }>(
        `SELECT id FROM users
          WHERE 'DIRECTOR' = ANY(roles) AND is_active = TRUE
            AND employment_status = 'ACTIVE'`,
      );
      recipientIds = Array.from(
        new Set([
          ...recipientIds,
          ...directors.rows
            .map(({ id }) => id)
            .filter((id) => id !== request.employee_id),
        ]),
      );
      notification = {
        title: "Đơn nghỉ phép cần Giám đốc duyệt",
        body: "Đơn cần Giám đốc duyệt theo số ngày nghỉ hoặc tổng ngày nghỉ trong tháng; Giám đốc có thể duyệt trực tiếp.",
        url: `/leave/${requestId}`,
      };
    } else if (request.status === "PENDING" && request.employee_roles.includes("DIRECTOR")) {
      notification = {
        title: "Đơn nghỉ phép của Giám đốc cần duyệt",
        body: "Vui lòng xử lý đơn được gán trong manager_id; quyết định của bạn hoàn tất luồng duyệt.",
        url: `/leave/${requestId}`,
      };
    } else {
      notification = {
        title: "Có đơn nghỉ phép cần duyệt",
        body: "Một nhân viên vừa gửi đơn nghỉ phép mới.",
        url: `/leave/${requestId}`,
      };
    }
  }
  if (request.is_revision) {
    notification = {
      ...notification,
      title: `[Đơn cập nhật] ${notification.title}`,
      body: "Đơn đã duyệt trước đó vừa được người nộp cập nhật và cần duyệt lại.",
    };
  }
  const [dispatch] = await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, {
      ...notification,
      type: "LEAVE_APPROVAL",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
  if (dispatch.failureStatus || dispatch.failureCode) {
    console.warn("[Leave Push Dispatch]", {
      requestId,
      recipients: recipientIds.length,
      subscriptions: dispatch.subscriptions,
      sent: dispatch.sent,
      failureStatus: dispatch.failureStatus,
      failureCode: dispatch.failureCode,
    });
  }
}

export async function notifyOutOfficeApprovers(
  requestId: string,
): Promise<void> {
  const requestResult = await query<{
    employee_id: string;
    manager_id: string | null;
  }>(
    `SELECT oo.employee_id, u.manager_id
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id WHERE oo.id = $1`,
    [requestId],
  );
  const request = requestResult.rows[0];
  if (!request) return;

  if (!request.manager_id || request.manager_id === request.employee_id) return;
  const approvers = await query<{ id: string }>(
    `SELECT id FROM users WHERE id = $1 AND is_active = TRUE AND employment_status = 'ACTIVE'`,
    [request.manager_id],
  );
  if (!approvers.rows.length) {
    console.warn(
      "[Out Office Notification] Không tìm thấy người duyệt trực tiếp",
      { requestId, managerId: request.manager_id },
    );
  }
  const recipientIds = approvers.rows.map(({ id }) => id);
  const notification = {
    title: "Có đơn ra ngoài cần duyệt",
    body: "Có đơn xin ra ngoài mới cần bạn duyệt.",
    url: `/out-office/${requestId}`,
  };
  const [dispatch] = await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, {
      ...notification,
      type: "OUT_OFFICE_APPROVAL",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
  if (dispatch.failureStatus || dispatch.failureCode) {
    console.warn("[Out Office Push Dispatch]", {
      requestId,
      recipients: approvers.rows.length,
      subscriptions: dispatch.subscriptions,
      sent: dispatch.sent,
      failureStatus: dispatch.failureStatus,
      failureCode: dispatch.failureCode,
    });
  }
}

export async function notifyLeaveRequester(
  requestId: string,
  status:
    | "WAITING_FOR_DOC"
    | "APPROVED_BY_LEAD"
    | "COMPLETED"
    | "REJECTED"
    | "REVISION_REJECTED",
) {
  const result = await query<{ employee_id: string }>(
    "SELECT employee_id FROM leave_requests WHERE id = $1",
    [requestId],
  );
  const employeeId = result.rows[0]?.employee_id;
  if (!employeeId) return;
  const messages = {
    WAITING_FOR_DOC: [
      "Đơn nghỉ phép đã được duyệt",
      "Nộp giấy đã ký để hoàn tất đơn.",
    ],
    COMPLETED: [
      "Đơn nghỉ phép đã được duyệt",
      "Đơn đã được ký duyệt đầy đủ. Mở chi tiết để xem đơn đã ký.",
    ],
    APPROVED_BY_LEAD: [
      "Đơn nghỉ phép đã qua cấp 1",
      "Đơn đang chờ Giám đốc duyệt cấp cuối.",
    ],
    REJECTED: [
      "Đơn nghỉ phép bị từ chối",
      "Mở chi tiết đơn để xem lý do từ chối.",
    ],
    REVISION_REJECTED: [
      "Bản cập nhật đơn nghỉ phép bị từ chối",
      "Đơn được giữ nguyên như bản đã duyệt trước đó. Mở chi tiết để xem lý do.",
    ],
  } as const;
  const notification = {
    title: messages[status][0],
    body: messages[status][1],
    url: `/leave/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers([employeeId], notification),
    createInAppNotifications([employeeId], {
      ...notification,
      type: "LEAVE_STATUS",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
}

/** Báo người nộp khi Kế toán huỷ đơn đã hoàn tất. */
export async function notifyRequestCancelled(
  requestType: "LEAVE" | "OUT_OFFICE",
  requestId: string,
  reason: string,
) {
  const table = requestType === "LEAVE" ? "leave_requests" : "out_office_requests";
  const result = await query<{ employee_id: string }>(
    `SELECT employee_id FROM ${table} WHERE id = $1`,
    [requestId],
  );
  const employeeId = result.rows[0]?.employee_id;
  if (!employeeId) return;
  const notification = {
    title:
      requestType === "LEAVE"
        ? "Đơn nghỉ phép đã bị Kế toán huỷ"
        : "Đơn ra ngoài đã bị Kế toán huỷ",
    body: `Lý do: ${reason}`.slice(0, 200),
    url: `/${requestType === "LEAVE" ? "leave" : "out-office"}/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers([employeeId], notification),
    createInAppNotifications([employeeId], {
      ...notification,
      type: requestType === "LEAVE" ? "LEAVE_STATUS" : "OUT_OFFICE_STATUS",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
}

export async function notifyOutOfficeRequester(
  requestId: string,
  status: "APPROVED" | "COMPLETED" | "REJECTED",
) {
  const result = await query<{ employee_id: string; request_kind: string }>(
    "SELECT employee_id, request_kind FROM out_office_requests WHERE id = $1",
    [requestId],
  );
  const employeeId = result.rows[0]?.employee_id;
  if (!employeeId) return;
  const isEarlyDeparture = result.rows[0].request_kind === "EARLY_DEPARTURE";
  const messages = {
    APPROVED: [
      isEarlyDeparture ? "Đơn về sớm đã được duyệt" : "Đơn ra ngoài đã được duyệt",
      isEarlyDeparture
        ? "Khi rời công ty, xuất trình đơn cho Bảo vệ xác nhận giờ thực tế."
        : "Khi bắt đầu ra, hãy xuất trình đơn cho Bảo vệ để ghi nhận giờ thực tế. Kế toán xác nhận khi bạn quay lại.",
    ],
    COMPLETED: [
      isEarlyDeparture ? "Đơn về sớm đã hoàn tất" : "Đơn ra ngoài đã hoàn tất",
      isEarlyDeparture
        ? "Bảo vệ đã xác nhận thời điểm bạn rời công ty."
        : "Kế toán đã xác nhận bạn quay lại làm việc.",
    ],
    REJECTED: [
      "Đơn ra ngoài bị từ chối",
      "Mở chi tiết đơn để xem lý do từ chối.",
    ],
  } as const;
  const notification = {
    title: messages[status][0],
    body: messages[status][1],
    url: `/out-office/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers([employeeId], notification),
    createInAppNotifications([employeeId], {
      ...notification,
      type: "OUT_OFFICE_STATUS",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
}

/** Báo Bảo vệ xác nhận thời điểm khởi hành sau khi đơn được duyệt. */
export async function notifyOutOfficeSecurityOfApprovedRequest(requestId: string): Promise<void> {
  const result = await query<{ id: string }>(
    `SELECT id FROM users WHERE 'SECURITY' = ANY(roles) AND is_active = TRUE AND employment_status = 'ACTIVE'`,
  );
  const recipientIds = result.rows.map(({ id }) => id);
  if (!recipientIds.length) return;
  const notification = {
    title: "Đơn ra ngoài chờ Bảo vệ xác nhận",
    body: "Đơn đã được duyệt; vui lòng ghi nhận thời điểm nhân viên thực tế bắt đầu ra ngoài.",
    url: `/out-office/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, { ...notification, type: "OUT_OFFICE_DEPARTURE_CONFIRMATION" })
      .catch((error) => console.error("[In-App Security Notification Error]", error)),
  ]);
}

/** Báo quản lý để nắm thông tin đi muộn; đây không phải yêu cầu phê duyệt. */
export async function notifyOutOfficeLateArrival(requestId: string): Promise<void> {
  const result = await query<{
    employee_id: string;
    employee_name: string;
    manager_id: string | null;
    request_date: string;
    end_time: string;
  }>(
    `SELECT oo.employee_id, u.full_name AS employee_name, u.manager_id,
            to_char(oo.request_date, 'DD/MM/YYYY') AS request_date,
            to_char(oo.end_time, 'HH24:MI') AS end_time
       FROM out_office_requests oo
       JOIN users u ON u.id = oo.employee_id
      WHERE oo.id = $1 AND oo.request_kind = 'LATE_ARRIVAL' AND oo.status = 'RECORDED'`,
    [requestId],
  );
  const request = result.rows[0];
  if (!request) return;

  let recipients: string[] = [];
  if (request.manager_id && request.manager_id !== request.employee_id) {
    const manager = await query<{ id: string }>(
      `SELECT id FROM users WHERE id = $1 AND is_active = TRUE AND employment_status = 'ACTIVE'`,
      [request.manager_id],
    );
    recipients = manager.rows.map(({ id }) => id);
  }
  if (!recipients.length) recipients = await getActiveDirectorIds([request.employee_id]);
  if (!recipients.length) return;

  const notification = {
    title: `${request.employee_name} khai báo đi muộn`,
    body: `Giờ đến làm ${request.end_time}, ngày ${formatIsoDateVN(request.request_date)}. Chỉ để nắm thông tin, không cần duyệt.`,
    url: `/out-office/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers(recipients, notification),
    createInAppNotifications(recipients, {
      ...notification,
      type: "OUT_OFFICE_LATE_ARRIVAL",
    }).catch((error) => console.error("[In-App Late Arrival Notification Error]", error)),
  ]);
}

/** Báo cho Kế toán khi Bảo vệ đã ghi nhận nhân viên bắt đầu ra ngoài. */
export async function notifyOutOfficeAccountantsOfReturnConfirmation(
  requestId: string,
): Promise<void> {
  const result = await query<ReturnRecipientSource>(
    `SELECT oo.employee_id, u.roles AS employee_roles, oo.approver_id
       FROM out_office_requests oo
       JOIN users u ON u.id = oo.employee_id
      WHERE oo.id = $1 AND oo.request_kind = 'OUTING'
        AND oo.status = 'APPROVED' AND oo.actual_departure_at IS NOT NULL`,
    [requestId],
  );
  const request = result.rows[0];
  if (!request) return;

  const recipientIds = await getReturnConfirmationRecipientIds(request);
  if (!recipientIds.length) return;

  const notification = {
    title: "Đơn ra ngoài chờ Kế toán xác nhận đã về",
    body: "Bảo vệ đã xác nhận nhân viên bắt đầu ra ngoài; vui lòng xác nhận khi nhân viên quay lại làm việc.",
    url: `/out-office/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, {
      ...notification,
      type: "OUT_OFFICE_RETURN_CONFIRMATION",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
}

/** Báo Kế toán khi nhân viên tự xác nhận về bằng ảnh Timemark (đơn đã hoàn tất). */
export async function notifyOutOfficeAccountantsOfReturnPhoto(
  requestId: string,
  warning: string | null,
): Promise<void> {
  const result = await query<ReturnRecipientSource & { employee_name: string }>(
    `SELECT oo.employee_id, u.roles AS employee_roles, oo.approver_id,
            u.full_name AS employee_name
       FROM out_office_requests oo
       JOIN users u ON u.id = oo.employee_id
      WHERE oo.id = $1 AND oo.return_method = 'PHOTO'`,
    [requestId],
  );
  const request = result.rows[0];
  if (!request) return;

  const recipientIds = await getReturnConfirmationRecipientIds(request);
  if (!recipientIds.length) return;

  const notification = {
    title: "Nhân viên đã tải ảnh xác nhận về",
    body: warning
      ? `${request.employee_name} đã tải ảnh Timemark. Lưu ý: ${warning}`
      : `${request.employee_name} đã tải ảnh Timemark; đơn ra ngoài đã tự hoàn tất.`,
    url: `/out-office/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, {
      ...notification,
      type: "OUT_OFFICE_RETURN_PHOTO",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
}

type ReturnRecipientSource = {
  employee_id: string;
  employee_roles: string[];
  approver_id: string | null;
};

/**
 * Người nhận thông báo xác nhận về: Kế toán đang hoạt động (trừ chủ đơn).
 * Chủ đơn là Kế toán duy nhất → gửi cho người duyệt (Quản lý/Giám đốc).
 */
async function getReturnConfirmationRecipientIds(
  request: ReturnRecipientSource,
): Promise<string[]> {
  const accountants = await query<{ id: string }>(
    `SELECT id FROM users
      WHERE 'ACCOUNTANT' = ANY(roles)
        AND is_active = TRUE
        AND employment_status = 'ACTIVE'`,
  );
  let recipientIds = accountants.rows
    .map(({ id }) => id)
    .filter((id) => id !== request.employee_id);

  if (
    request.employee_roles.includes("ACCOUNTANT") &&
    accountants.rows.length === 1 &&
    request.approver_id
  ) {
    const fallbackApprover = await query<{ id: string }>(
      `SELECT id FROM users
        WHERE id = $1
          AND roles && ARRAY['MANAGER', 'DIRECTOR']::character varying(20)[]
          AND is_active = TRUE
          AND employment_status = 'ACTIVE'`,
      [request.approver_id],
    );
    recipientIds = fallbackApprover.rows.map(({ id }) => id);
  }
  return recipientIds;
}

/** Giám đốc đang hoạt động, trừ các id đã nhận thông báo khác hoặc là chủ đơn. */
async function getActiveDirectorIds(
  excludeIds: Array<string | null>,
): Promise<string[]> {
  const directors = await query<{ id: string }>(
    `SELECT id FROM users
      WHERE 'DIRECTOR' = ANY(roles) AND is_active = TRUE
        AND employment_status = 'ACTIVE'`,
  );
  return directors.rows
    .map(({ id }) => id)
    .filter((id) => !excludeIds.includes(id));
}

/**
 * Báo để Giám đốc biết khi có đơn nghỉ phép mới. Chỉ gọi lúc tạo đơn.
 * Bỏ qua trường hợp Giám đốc đã nhận thông báo "cần duyệt" từ notifyLeaveApprovers.
 */
export async function notifyDirectorsOfNewLeave(
  requestId: string,
): Promise<void> {
  const result = await query<{
    employee_id: string;
    full_name: string;
    employee_roles: string[];
    manager_id: string | null;
    status: string;
    duration_days: number;
    requires_director_approval: boolean;
    start_day_part: "MORNING" | "AFTERNOON";
    end_day_part: "MORNING" | "AFTERNOON";
    start_date: string;
    end_date: string;
  }>(
    `SELECT lr.employee_id, u.full_name, u.roles AS employee_roles, u.manager_id,
            lr.status, lr.duration_days::float AS duration_days,
            lr.requires_director_approval,
            lr.start_day_part, lr.end_day_part,
            to_char(lr.start_date, 'DD/MM/YYYY') AS start_date,
            to_char(lr.end_date, 'DD/MM/YYYY') AS end_date
       FROM leave_requests lr JOIN users u ON u.id = lr.employee_id
      WHERE lr.id = $1`,
    [requestId],
  );
  const request = result.rows[0];
  if (!request) return;

  // Đơn cần Giám đốc của nhân viên: Giám đốc đã nhận thông báo cần duyệt.
  if (
    request.status === "PENDING" &&
    request.requires_director_approval &&
    !request.employee_roles.includes("DIRECTOR")
  ) {
    return;
  }

  const recipientIds = await getActiveDirectorIds([
    request.employee_id,
    request.manager_id,
  ]);
  if (!recipientIds.length) return;

  const duration = String(request.duration_days).replace(".", ",");
  const period = formatIsoDateRangeVN(
    request.start_date,
    request.end_date,
    " – ",
  );
  const leavePeriod = formatLeavePeriod(
    request.start_date,
    request.end_date,
    request.start_day_part,
    request.end_day_part,
  );
  const notification = {
    title: `${request.full_name} vừa tạo đơn nghỉ phép`,
    body: `${duration} ngày (${leavePeriod}), ${period}`,
    url: `/leave/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, {
      ...notification,
      type: "LEAVE_CREATED",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
}

/** Báo để Giám đốc biết khi có đơn ra ngoài mới. Chỉ gọi lúc tạo đơn. */
export async function notifyDirectorsOfNewOutOffice(
  requestId: string,
): Promise<void> {
  const result = await query<{
    employee_id: string;
    full_name: string;
    manager_id: string | null;
    request_date: string;
    start_time: string;
    end_time: string;
  }>(
    `SELECT oo.employee_id, u.full_name, u.manager_id,
            to_char(oo.request_date, 'DD/MM/YYYY') AS request_date,
            to_char(oo.start_time, 'HH24:MI') AS start_time,
            to_char(oo.end_time, 'HH24:MI') AS end_time
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
      WHERE oo.id = $1`,
    [requestId],
  );
  const request = result.rows[0];
  if (!request) return;

  const recipientIds = await getActiveDirectorIds([
    request.employee_id,
    request.manager_id,
  ]);
  if (!recipientIds.length) return;

  const notification = {
    title: `${request.full_name} vừa tạo đơn ra ngoài`,
    body: `${request.start_time}–${request.end_time}, ${formatIsoDateVN(request.request_date)}`,
    url: `/out-office/${requestId}`,
  };
  await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, {
      ...notification,
      type: "OUT_OFFICE_CREATED",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
}

/* ------------------------------------------------------------------ */
/* Thông báo để Trưởng nhóm nắm được thành viên nào nghỉ / ra ngoài.   */
/* ------------------------------------------------------------------ */

export type TeamLeadEvent =
  | "CREATED"
  | "UPDATED"
  | "CANCELLED_BY_EMPLOYEE"
  | "REVISION_CANCELLED"
  | "CANCELLED_BY_ACCOUNTANT";

/** Trưởng nhóm cùng team với nhân viên (trừ chính nhân viên và các id loại trừ). */
async function getTeamLeadIds(
  employeeId: string,
  excludeIds: Array<string | null>,
): Promise<string[]> {
  const result = await query<{ id: string }>(
    `SELECT DISTINCT tl.id
       FROM users e
       JOIN team_leads l ON l.team_id = e.team_id
       JOIN users tl ON tl.id = l.user_id
      WHERE e.id = $1
        AND 'TEAM_LEAD' = ANY(tl.roles) AND tl.is_active = TRUE
        AND tl.employment_status = 'ACTIVE' AND tl.id <> e.id`,
    [employeeId],
  );
  return result.rows.map(({ id }) => id).filter((id) => !excludeIds.includes(id));
}

async function sendTeamLeadNotification(
  info: { employee_id: string; manager_id: string | null },
  event: TeamLeadEvent,
  notification: PushPayload,
  type: string,
): Promise<void> {
  // Tạo/sửa đơn: Quản lý trực tiếp đã nhận thông báo "cần duyệt", không gửi trùng.
  const exclude =
    event === "CREATED" || event === "UPDATED" ? [info.manager_id] : [];
  const recipientIds = await getTeamLeadIds(info.employee_id, exclude);
  if (!recipientIds.length) return;
  await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, { ...notification, type }).catch(
      (error) => console.error("[In-App Notification Error]", error),
    ),
  ]);
}

export type LeaveTeamLeadInfo = {
  id: string;
  employee_id: string;
  manager_id: string | null;
  full_name: string;
  duration_days: number;
  start_date: string;
  end_date: string;
  start_day_part: "MORNING" | "AFTERNOON";
  end_day_part: "MORNING" | "AFTERNOON";
};

/** Đọc thông tin đơn nghỉ phép để báo Trưởng nhóm (gọi trước khi xoá đơn nếu cần). */
export async function getLeaveTeamLeadInfo(
  requestId: string,
): Promise<LeaveTeamLeadInfo | null> {
  const result = await query<LeaveTeamLeadInfo>(
    `SELECT lr.id, lr.employee_id, u.manager_id, u.full_name,
            lr.duration_days::float AS duration_days,
            to_char(lr.start_date, 'DD/MM/YYYY') AS start_date,
            to_char(lr.end_date, 'DD/MM/YYYY') AS end_date,
            lr.start_day_part, lr.end_day_part
       FROM leave_requests lr JOIN users u ON u.id = lr.employee_id
      WHERE lr.id = $1`,
    [requestId],
  );
  return result.rows[0] || null;
}

export async function notifyTeamLeadsOfLeave(
  requestOrInfo: string | LeaveTeamLeadInfo | null,
  event: TeamLeadEvent,
): Promise<void> {
  const info =
    typeof requestOrInfo === "string"
      ? await getLeaveTeamLeadInfo(requestOrInfo)
      : requestOrInfo;
  if (!info) return;

  const duration = String(info.duration_days).replace(".", ",");
  const leavePeriod = formatLeavePeriod(
    info.start_date,
    info.end_date,
    info.start_day_part,
    info.end_day_part,
  );
  const period = formatIsoDateRangeVN(info.start_date, info.end_date, " – ");
  const detail = `${duration} ngày (${leavePeriod}), ${period}`;
  const name = info.full_name;
  const titles: Record<TeamLeadEvent, string> = {
    CREATED: `${name} vừa tạo đơn nghỉ phép`,
    UPDATED: `${name} vừa cập nhật đơn nghỉ phép`,
    CANCELLED_BY_EMPLOYEE: `${name} đã hủy đơn nghỉ phép`,
    REVISION_CANCELLED: `${name} đã hủy bản cập nhật đơn nghỉ phép`,
    CANCELLED_BY_ACCOUNTANT: `Đơn nghỉ phép của ${name} đã bị Kế toán hủy`,
  };
  const body =
    event === "REVISION_CANCELLED" ? `Giữ nguyên đơn đã duyệt: ${detail}` : detail;
  // Nhân viên hủy đơn chờ duyệt = xoá hẳn đơn, không còn trang chi tiết để mở.
  const url = event === "CANCELLED_BY_EMPLOYEE" ? "/" : `/leave/${info.id}`;
  await sendTeamLeadNotification(
    info,
    event,
    { title: titles[event], body, url },
    "LEAVE_TEAM",
  );
}

export type OutOfficeTeamLeadInfo = {
  id: string;
  employee_id: string;
  manager_id: string | null;
  full_name: string;
  request_kind: string;
  request_date: string;
  start_time: string;
  end_time: string;
};

/** Đọc thông tin đơn ra ngoài để báo Trưởng nhóm (gọi trước khi xoá đơn nếu cần). */
export async function getOutOfficeTeamLeadInfo(
  requestId: string,
): Promise<OutOfficeTeamLeadInfo | null> {
  const result = await query<OutOfficeTeamLeadInfo>(
    `SELECT oo.id, oo.employee_id, u.manager_id, u.full_name, oo.request_kind,
            to_char(oo.request_date, 'DD/MM/YYYY') AS request_date,
            to_char(oo.start_time, 'HH24:MI') AS start_time,
            to_char(oo.end_time, 'HH24:MI') AS end_time
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
      WHERE oo.id = $1`,
    [requestId],
  );
  return result.rows[0] || null;
}

export async function notifyTeamLeadsOfOutOffice(
  requestOrInfo: string | OutOfficeTeamLeadInfo | null,
  event: TeamLeadEvent,
): Promise<void> {
  const info =
    typeof requestOrInfo === "string"
      ? await getOutOfficeTeamLeadInfo(requestOrInfo)
      : requestOrInfo;
  if (!info) return;

  const label =
    info.request_kind === "LATE_ARRIVAL"
      ? "khai báo đi muộn"
      : info.request_kind === "EARLY_DEPARTURE"
        ? "đơn về sớm"
        : "đơn ra ngoài";
  const name = info.full_name;
  const titles: Record<TeamLeadEvent, string> = {
    CREATED: `${name} vừa tạo ${label}`,
    UPDATED: `${name} vừa cập nhật ${label}`,
    CANCELLED_BY_EMPLOYEE: `${name} đã hủy ${label}`,
    REVISION_CANCELLED: `${name} đã hủy bản cập nhật ${label}`,
    CANCELLED_BY_ACCOUNTANT: `${label.charAt(0).toUpperCase()}${label.slice(1)} của ${name} đã bị Kế toán hủy`,
  };
  const url = event === "CANCELLED_BY_EMPLOYEE" ? "/" : `/out-office/${info.id}`;
  await sendTeamLeadNotification(
    info,
    event,
    {
      title: titles[event],
      body: `${info.start_time}–${info.end_time}, ${formatIsoDateVN(info.request_date)}`,
      url,
    },
    "OUT_OFFICE_TEAM",
  );
}

/**
 * Người nộp hủy đơn về sớm đã duyệt, hoặc đổi sang đơn ra ngoài: báo Trưởng nhóm và
 * Bảo vệ (đơn về sớm đang chờ Bảo vệ xác nhận không còn hiệu lực). Khi hủy báo thêm
 * người duyệt và quản lý trực tiếp; khi đổi thì quản lý nhận thông báo "cần duyệt" riêng.
 */
export async function notifyEarlyDepartureChanged(
  requestId: string,
  event: "CANCELLED" | "CONVERTED_TO_OUTING",
): Promise<void> {
  const result = await query<{
    employee_id: string;
    manager_id: string | null;
    approver_id: string | null;
    full_name: string;
    request_date: string;
    start_time: string;
    end_time: string;
  }>(
    `SELECT oo.employee_id, u.manager_id, oo.approver_id, u.full_name,
            to_char(oo.request_date, 'YYYY-MM-DD') AS request_date,
            to_char(oo.start_time, 'HH24:MI') AS start_time,
            to_char(oo.end_time, 'HH24:MI') AS end_time
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
      WHERE oo.id = $1`,
    [requestId],
  );
  const info = result.rows[0];
  if (!info) return;
  const [security, teamLeads] = await Promise.all([
    query<{ id: string }>(
      `SELECT id FROM users WHERE 'SECURITY' = ANY(roles) AND is_active = TRUE AND employment_status = 'ACTIVE'`,
    ),
    getTeamLeadIds(info.employee_id, []),
  ]);
  const approvers = event === "CANCELLED" ? [info.manager_id, info.approver_id] : [];
  const recipientIds = Array.from(
    new Set(
      [...approvers, ...teamLeads, ...security.rows.map(({ id }) => id)]
        .filter((id): id is string => Boolean(id) && id !== info.employee_id),
    ),
  );
  if (!recipientIds.length) return;
  const date = formatIsoDateVN(info.request_date);
  const notification =
    event === "CANCELLED"
      ? {
          title: `${info.full_name} đã hủy đơn về sớm`,
          body: `Đơn về sớm từ ${info.start_time}, ${date} không còn hiệu lực.`,
          url: `/out-office/${requestId}`,
        }
      : {
          title: `${info.full_name} đổi đơn về sớm thành đơn ra ngoài`,
          body: `Ra ngoài ${info.start_time}–${info.end_time}, ${date}; đơn về sớm cũ hết hiệu lực, đơn ra ngoài đang chờ duyệt lại.`,
          url: `/out-office/${requestId}`,
        };
  await Promise.all([
    sendPushToUsers(recipientIds, notification),
    createInAppNotifications(recipientIds, {
      ...notification,
      type: "OUT_OFFICE_CHANGED",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
  ]);
}

/**
 * Trưởng nhóm hủy đơn ra ngoài / đi muộn / về sớm chưa hoàn tất: báo người nộp,
 * quản lý trực tiếp, các Trưởng nhóm khác của team; đơn đã duyệt thì báo cả Bảo vệ.
 */
export async function notifyOutOfficeCancelledByTeamLead(
  requestId: string,
  actorId: string,
  reason: string,
  notifySecurity: boolean,
): Promise<void> {
  const result = await query<{
    employee_id: string;
    manager_id: string | null;
    full_name: string;
    actor_name: string | null;
    request_kind: string;
    request_date: string;
    start_time: string;
    end_time: string;
  }>(
    `SELECT oo.employee_id, u.manager_id, u.full_name,
            (SELECT full_name FROM users WHERE id = $2) AS actor_name, oo.request_kind,
            to_char(oo.request_date, 'YYYY-MM-DD') AS request_date,
            to_char(oo.start_time, 'HH24:MI') AS start_time,
            to_char(oo.end_time, 'HH24:MI') AS end_time
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
      WHERE oo.id = $1`,
    [requestId, actorId],
  );
  const info = result.rows[0];
  if (!info) return;
  const label =
    info.request_kind === "LATE_ARRIVAL"
      ? "Khai báo đi muộn"
      : info.request_kind === "EARLY_DEPARTURE"
        ? "Đơn về sớm"
        : "Đơn ra ngoài";
  const actor = info.actor_name || "Trưởng nhóm";
  const url = `/out-office/${requestId}`;
  const detail = `${info.start_time}–${info.end_time}, ${formatIsoDateVN(info.request_date)}. Lý do: ${reason}`.slice(0, 200);
  const [security, teamLeads] = await Promise.all([
    notifySecurity
      ? query<{ id: string }>(
          `SELECT id FROM users WHERE 'SECURITY' = ANY(roles) AND is_active = TRUE AND employment_status = 'ACTIVE'`,
        )
      : Promise.resolve({ rows: [] as Array<{ id: string }> }),
    getTeamLeadIds(info.employee_id, [actorId]),
  ]);
  const others = Array.from(
    new Set(
      [info.manager_id, ...teamLeads, ...security.rows.map(({ id }) => id)].filter(
        (id): id is string => Boolean(id) && id !== actorId && id !== info.employee_id,
      ),
    ),
  );
  const toEmployee = {
    title: `${label} của bạn đã bị Trưởng nhóm hủy`,
    body: detail,
    url,
  };
  const toOthers = {
    title: `${actor} đã hủy ${label.toLowerCase()} của ${info.full_name}`,
    body: detail,
    url,
  };
  await Promise.all([
    sendPushToUsers([info.employee_id], toEmployee),
    createInAppNotifications([info.employee_id], {
      ...toEmployee,
      type: "OUT_OFFICE_STATUS",
    }).catch((error) => console.error("[In-App Notification Error]", error)),
    ...(others.length
      ? [
          sendPushToUsers(others, toOthers),
          createInAppNotifications(others, {
            ...toOthers,
            type: "OUT_OFFICE_CHANGED",
          }).catch((error) => console.error("[In-App Notification Error]", error)),
        ]
      : []),
  ]);
}
