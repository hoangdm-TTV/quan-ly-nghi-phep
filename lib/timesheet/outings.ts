import { query } from "@/lib/db/pool";
import { RETURN_AT_SQL } from "@/lib/out-office/time-deviation";
import { daysInMonth, isoDateOf } from "./month";
import type { DayOutings, MonthOutings } from "./work-rules";

const minutesOfDay = (time: string) => `FLOOR(EXTRACT(EPOCH FROM ${time}) / 60)::int`;
/** Phút trong ngày của một thời điểm; NULL nếu chưa có hoặc rơi vào ngày khác ngày của đơn. */
const minutesIfSameDay = (at: string) => {
  const local = `(${at} AT TIME ZONE 'Asia/Ho_Chi_Minh')`;
  return `CASE WHEN ${local}::date = oo.request_date THEN ${minutesOfDay(`${local}::time`)} END`;
};
const PLANNED_START = minutesOfDay("oo.start_time");
const PLANNED_END = minutesOfDay("oo.end_time");

/**
 * Đơn ra ngoài đã duyệt trong tháng, theo id nhân viên. Việc công lấy khung giờ trong đơn, về muộn hơn thì tính
 * tới lúc về. Việc riêng lấy giờ ra, giờ về đã xác nhận, chưa có thì theo đơn.
 * `userId` null: cả công ty. Nơi gọi phải kiểm tra quyền.
 */
export async function getOutings(month: string, userId: string | null = null): Promise<Map<string, MonthOutings>> {
  const result = await query<{ employee_id: string; day: number; list: keyof DayOutings; start: number; end: number }>(
    `SELECT oo.employee_id, EXTRACT(DAY FROM oo.request_date)::int AS day, kind.list,
            CASE kind.list WHEN 'work' THEN ${PLANNED_START}
              ELSE COALESCE(${minutesIfSameDay("oo.actual_departure_at")}, ${PLANNED_START}) END AS start,
            CASE kind.list WHEN 'work' THEN GREATEST(${PLANNED_END}, ${minutesIfSameDay(RETURN_AT_SQL)})
              ELSE COALESCE(${minutesIfSameDay(RETURN_AT_SQL)}, ${PLANNED_END}) END AS "end"
       FROM out_office_requests oo
      CROSS JOIN LATERAL (SELECT CASE oo.reason_type WHEN 'WORK' THEN 'work' ELSE 'personal' END AS list) kind
      WHERE oo.request_kind = 'OUTING' AND oo.reason_type IN ('WORK', 'PERSONAL')
        AND oo.status IN ('APPROVED', 'RECORDED', 'COMPLETED')
        AND oo.request_date BETWEEN $1::date AND $2::date
        AND ($3::uuid IS NULL OR oo.employee_id = $3::uuid)`,
    [isoDateOf(month, 1), isoDateOf(month, daysInMonth(month)), userId],
  );
  const byUser = new Map<string, MonthOutings>();
  for (const { employee_id, day, list, start, end } of result.rows) {
    const outings: MonthOutings = byUser.get(employee_id) ?? new Map();
    const today = outings.get(day) ?? { work: [], personal: [] };
    today[list].push([start, end]);
    byUser.set(employee_id, outings.set(day, today));
  }
  return byUser;
}
