import "server-only";
import { query } from "@/lib/db/pool";
import { hasApprovalQueue } from "@/lib/auth/roles";
import type { ApprovalCounts } from "@/lib/dashboard/approval-counts";
import { pendingLeaveQueueSql } from "@/lib/leave/queries";
import { pendingOutOfficeQueuesSql } from "@/lib/out-office/queries";
import type { SafeUser } from "@/lib/types/user";

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  url: string | null;
  read_at: string | null;
  created_at: string;
};

export type Updates = {
  approvalCounts: ApprovalCounts;
  /**
   * Đổi mỗi khi có đơn được thêm, sửa hoặc xử lý (bảng data_versions). Chỉ có với người có hàng đợi: một đơn
   * vào, một đơn ra cùng lúc thì số đếm giữ nguyên, chỉ số này cho biết danh sách đã khác.
   */
  requestsVersion: string | null;
  /** Vắng mặt khi giống hệt bản client đang giữ. */
  notifications?: { version: string; unread: number; items: NotificationItem[] };
};

/** $1 = người nhận. Thêm `id` để tin tạo cùng lúc luôn ra cùng thứ tự, nếu không mã phiên bản đổi liên tục. */
const LATEST_NOTIFICATIONS = `SELECT id, type, title, body, url, read_at, created_at
         FROM notifications
        WHERE user_id = $1
        ORDER BY created_at DESC, id
        LIMIT 30`;

const countSql = (queueSql: string | null) => (queueSql ? `(SELECT COUNT(*)::int ${queueSql})` : "0");

/**
 * Trả lời một lượt hỏi nền của tab đang mở: số đơn chờ và thông báo. Lượt này lặp lại suốt trên mọi máy nên gộp
 * trong một câu SQL; danh sách thông báo chỉ đọc và gửi khi khác bản client đang giữ (`seenNotifications`).
 */
export async function getUpdates(user: SafeUser, seenNotifications: string | null): Promise<Updates> {
  const outOffice = pendingOutOfficeQueuesSql(user);
  const { rows } = await query<
    ApprovalCounts & { requestsVersion: string | null; unread: number; listHash: string | null }
  >(
    `SELECT ${countSql(pendingLeaveQueueSql(user))} AS "leave",
            ${countSql(outOffice.approvals)} AS "outOffice",
            ${countSql(outOffice.returns)} AS "outOfficeReturns",
            ${countSql(outOffice.departures)} AS "outOfficeDepartures",
            ${hasApprovalQueue(user) ? "(SELECT version FROM data_versions WHERE name = 'requests')" : "NULL"} AS "requestsVersion",
            (SELECT COUNT(*)::int FROM notifications WHERE user_id = $1 AND read_at IS NULL) AS "unread",
            (SELECT md5(string_agg(id::text || (read_at IS NULL), ',' ORDER BY created_at DESC, id))
               FROM (${LATEST_NOTIFICATIONS}) latest) AS "listHash"`,
    outOffice.params,
  );
  const { requestsVersion, unread, listHash, ...approvalCounts } = rows[0];
  const version = `${unread}.${listHash ?? ""}`;
  if (version === seenNotifications) return { approvalCounts, requestsVersion };

  const { rows: items } = await query<NotificationItem>(LATEST_NOTIFICATIONS, [user.id]);
  return { approvalCounts, requestsVersion, notifications: { version, unread, items } };
}
