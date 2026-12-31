import { query } from "@/lib/db/pool";
import { pushRowLimit, type RowLimit } from "@/lib/db/row-limit";
import type { SafeUser } from "@/lib/types/user";
import { canSubmitPersonalRequests } from "@/lib/auth/roles";
import { OUT_OFFICE_FROM_SQL, OUT_OFFICE_TRACKED_COLUMNS_SQL } from "./select";
import type { OutOfficeDetail } from "./types";

/** Điều kiện của danh sách đơn cá nhân, dùng chung cho đọc và đếm. */
function visibleOutOfficeWhere(
  user: SafeUser,
  statusFilter?: string,
  dateRange?: { fromDate?: string; toDate?: string },
) {
  const params: unknown[] = [user.id];
  const conditions = ["oo.employee_id = $1"];
  if (statusFilter && statusFilter !== "ALL") {
    conditions.push(`oo.status = $${params.push(statusFilter)}`);
  }
  // Lọc ngày ngay trong SQL (xuất Excel) thay vì tải hết rồi lọc trong JS.
  if (dateRange?.fromDate) {
    conditions.push(`oo.request_date >= $${params.push(dateRange.fromDate)}::date`);
  }
  if (dateRange?.toDate) {
    conditions.push(`oo.request_date <= $${params.push(dateRange.toDate)}::date`);
  }
  return { whereSql: conditions.join(" AND "), params };
}

/** Tổng số đơn cá nhân khớp bộ lọc của `getVisibleOutOfficeRequests` (để phân trang). */
export async function countVisibleOutOfficeRequests(user: SafeUser, statusFilter?: string): Promise<number> {
  if (!canSubmitPersonalRequests(user)) return 0;
  const { whereSql, params } = visibleOutOfficeWhere(user, statusFilter);
  const result = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM out_office_requests oo WHERE ${whereSql}`,
    params,
  );
  return result.rows[0].total;
}

/**
 * Danh sách đơn ra ngoài của chính người dùng đang đăng nhập.
 */
export async function getVisibleOutOfficeRequests(
  user: SafeUser,
  statusFilter?: string,
  rowLimit?: RowLimit,
  dateRange?: { fromDate?: string; toDate?: string },
): Promise<OutOfficeDetail[]> {
  if (!canSubmitPersonalRequests(user)) return [];
  const { whereSql, params } = visibleOutOfficeWhere(user, statusFilter, dateRange);
  const sql = `
    SELECT ${OUT_OFFICE_TRACKED_COLUMNS_SQL}
    ${OUT_OFFICE_FROM_SQL}
    WHERE ${whereSql}
    ORDER BY oo.created_at DESC, oo.id
    ${pushRowLimit(params, rowLimit)}
  `;

  const res = await query<OutOfficeDetail>(sql, params);
  return res.rows;
}

export type OngoingOuting = {
  id: string;
  request_kind: "OUTING" | "EARLY_DEPARTURE";
  request_date: string;
  start_time: string;
  end_time: string;
  /** Bảo vệ đã xác nhận ra, còn chờ xác nhận về. */
  has_departed: boolean;
};

/** Đơn đã duyệt mà chính người nộp phải làm bước tiếp theo (đưa Bảo vệ xem, tải ảnh về). */
export async function getOngoingOutings(employeeId: string): Promise<OngoingOuting[]> {
  const result = await query<OngoingOuting>(
    `SELECT id, request_kind,
            TO_CHAR(request_date, 'YYYY-MM-DD') AS request_date,
            TO_CHAR(start_time, 'HH24:MI') AS start_time,
            TO_CHAR(end_time, 'HH24:MI') AS end_time,
            actual_departure_at IS NOT NULL AS has_departed
       FROM out_office_requests
      WHERE employee_id = $1
        AND status = 'APPROVED'
        AND ((request_kind = 'OUTING' AND actual_departure_at IS NOT NULL)
          OR (request_kind IN ('OUTING', 'EARLY_DEPARTURE') AND actual_departure_at IS NULL
              AND request_date >= (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
      ORDER BY has_departed DESC, request_date, start_time
      LIMIT 3`,
    [employeeId],
  );
  return result.rows;
}
