import {
  IS_LATE_RETURN_SQL,
  RETURN_DELTA_SQL,
  RETURN_TIME_WARNING_SQL,
} from "@/lib/out-office/time-deviation";
import type { BehaviorSettings } from "./settings";

type SignalSettings = Pick<
  BehaviorSettings,
  "startTime" | "endTime" | "graceMinutes" | "excludedSections" | "disabledSignals"
>;

/** Giá trị cho tham số $4 của `SIGNALS_SQL`. */
export function signalSettingsParam({
  startTime,
  endTime,
  graceMinutes,
  excludedSections,
  disabledSignals,
}: SignalSettings): string {
  return JSON.stringify({ startTime, endTime, graceMinutes, excludedSections, disabledSignals });
}

const VN_TZ = "'Asia/Ho_Chi_Minh'";
const vnDay = (column: string) => `(${column} AT TIME ZONE ${VN_TZ})::date`;

/** So trực tiếp trên cột (không bọc hàm) để dùng được index theo thời điểm. */
const inRange = (column: string) => `${column} >= ($1::date)::timestamp AT TIME ZONE ${VN_TZ}
        AND ${column} < ($2::date + 1)::timestamp AT TIME ZONE ${VN_TZ}`;
const ofEmployee = (column: string) => `($3::uuid IS NULL OR ${column} = $3::uuid)`;

/** Ngày không làm việc: Chủ nhật hoặc ngày lễ đang áp dụng. */
const isDayOff = (day: string) => `(EXTRACT(ISODOW FROM ${day}) = 7 OR EXISTS (
          SELECT 1 FROM holidays hd WHERE hd.is_active AND ${day} BETWEEN hd.start_date AND hd.end_date))`;

/** Đơn của lịch sử `h` (nghỉ phép hoặc ra ngoài), để biết chủ đơn. */
const REQUEST_OWNER_JOIN = `JOIN LATERAL (
          SELECT employee_id FROM leave_requests WHERE h.request_type = 'LEAVE' AND id = h.request_id
          UNION ALL
          SELECT employee_id FROM out_office_requests WHERE h.request_type = 'OUT_OFFICE' AND id = h.request_id
        ) r ON ${ofEmployee("r.employee_id")}`;

/**
 * Đặt cuối NOT EXISTS để PostgreSQL tra đơn theo từng dòng bằng index, không ghép cả bảng: nó đoán sai số
 * dòng đọc từ jsonb nên tự chọn cách ghép chậm hơn nhiều khi xem cả năm.
 */
const LOOKUP_PER_ROW = "OFFSET 0";

/** Giờ chấm trong ô thứ `index` của một ngày; NULL nếu ô trống hoặc là ký hiệu. */
const clockAt = (index: 0 | 1) =>
  `CASE WHEN cell.day ->> ${index} ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' THEN (cell.day ->> ${index})::time END`;
const setting = (name: keyof SignalSettings) => `($4::jsonb ->> '${name}')`;
const minutesFrom = (earlier: string, later: string) => `FLOOR(EXTRACT(EPOCH FROM (${later}) - (${earlier})) / 60)::int`;

/**
 * Đi muộn/về sớm theo giờ chấm công mà không có đơn nào giải thích. Chỉ xét ngày làm việc đã qua, có đủ
 * giờ vào và giờ ra, không có ký hiệu nghỉ hay giờ ca đêm ở hai ô sau, để thiếu dữ liệu không thành lỗi
 * của nhân viên. Đơn bị từ chối vẫn là đã làm đơn (đã tính ở dấu hiệu Bị từ chối).
 */
const ATTENDANCE_SIGNALS_SQL = `SELECT a.user_id, gap.kind, a.day, gap.minutes, 'ATTENDANCE', a.id
        FROM (
          SELECT ar.id, ar.user_id, ar.month + (cell.position - 1)::int AS day,
                 ${clockAt(0)} AS time_in, ${clockAt(1)} AS time_out
            FROM attendance_rows ar
           CROSS JOIN LATERAL jsonb_array_elements(ar.days) WITH ORDINALITY AS cell(day, position)
           WHERE ar.user_id IS NOT NULL AND ${ofEmployee("ar.user_id")}
             AND ar.month BETWEEN DATE_TRUNC('month', $1::date)::date AND $2::date
             AND COALESCE(cell.day ->> 2, '') = '' AND COALESCE(cell.day ->> 3, '') = ''
             AND lower(btrim(ar.section)) <> ALL (
               SELECT lower(name) FROM jsonb_array_elements_text($4::jsonb -> 'excludedSections') AS excluded(name))
             AND NOT EXISTS (SELECT 1 FROM behavior_attendance_exemptions ex WHERE ex.user_id = ar.user_id)
          -- Tách riêng để giờ vào/ra chỉ phải đọc từ chữ một lần cho mỗi ngày.
          OFFSET 0
        ) a
        CROSS JOIN LATERAL (VALUES
          ('LATE_NO_REQUEST', 'LATE_ARRIVAL', ${minutesFrom(`${setting("startTime")}::time`, "a.time_in")}),
          ('EARLY_NO_REQUEST', 'EARLY_DEPARTURE', ${minutesFrom("a.time_out", `${setting("endTime")}::time`)})
        ) AS gap(kind, request_kind, minutes)
       WHERE a.time_out > a.time_in AND gap.minutes > ${setting("graceMinutes")}::int
         AND a.day BETWEEN $1::date AND $2::date AND a.day < (NOW() AT TIME ZONE ${VN_TZ})::date
         AND NOT ${isDayOff("a.day")}
         AND NOT EXISTS (
           SELECT 1 FROM out_office_requests oo
            WHERE oo.employee_id = a.user_id AND oo.request_date = a.day AND oo.status <> 'CANCELLED'
              AND (oo.request_kind = gap.request_kind OR (oo.request_kind = 'OUTING' AND CASE gap.kind
                WHEN 'LATE_NO_REQUEST' THEN oo.start_time <= a.time_in ELSE oo.end_time >= a.time_out END))
            ${LOOKUP_PER_ROW})
         -- Nghỉ buổi sáng thì không xét giờ vào, nghỉ buổi chiều thì không xét giờ ra.
         AND NOT EXISTS (
           SELECT 1 FROM leave_requests lr
            WHERE lr.employee_id = a.user_id AND lr.status NOT IN ('REJECTED', 'CANCELLED')
              AND a.day BETWEEN lr.start_date AND lr.end_date
              AND CASE gap.kind
                WHEN 'LATE_NO_REQUEST' THEN a.day > lr.start_date OR lr.start_day_part = 'MORNING'
                ELSE a.day < lr.end_date OR lr.end_day_part = 'AFTERNOON' END
            ${LOOKUP_PER_ROW})`;

/**
 * Mỗi dòng là một dấu hiệu. Tham số: $1 từ ngày, $2 đến ngày, $3 nhân viên (NULL = tất cả).
 * $4: cài đặt dạng JSON (xem `signalSettingsParam`).
 * Cột: employee_id, kind, day, minutes, request_type, request_id.
 */
export const SIGNALS_SQL = `SELECT * FROM (
      SELECT oo.employee_id, oo.request_kind::text AS kind, oo.request_date AS day,
             0 AS minutes, 'OUT_OFFICE' AS request_type, oo.id AS request_id
        FROM out_office_requests oo
       WHERE oo.request_kind IN ('LATE_ARRIVAL', 'EARLY_DEPARTURE')
         AND oo.status IN ('APPROVED', 'RECORDED', 'COMPLETED')
         AND NOT ${isDayOff("oo.request_date")}
         AND oo.request_date BETWEEN $1::date AND $2::date AND ${ofEmployee("oo.employee_id")}
      UNION ALL
      ${ATTENDANCE_SIGNALS_SQL}
      UNION ALL
      -- Ra ngoài vì công việc thì về trễ không tính.
      SELECT oo.employee_id, 'LATE_RETURN', oo.request_date, ${RETURN_DELTA_SQL}, 'OUT_OFFICE', oo.id
        FROM out_office_requests oo
       WHERE oo.request_kind = 'OUTING' AND oo.reason_type = 'PERSONAL' AND oo.status = 'COMPLETED'
         AND oo.request_date BETWEEN $1::date AND $2::date AND ${ofEmployee("oo.employee_id")}
         AND ${IS_LATE_RETURN_SQL}
      UNION ALL
      SELECT oo.employee_id, 'PHOTO_ISSUE', oo.request_date, 0, 'OUT_OFFICE', oo.id
        FROM out_office_requests oo
       WHERE oo.request_kind = 'OUTING' AND oo.status = 'COMPLETED'
         AND oo.request_date BETWEEN $1::date AND $2::date AND ${ofEmployee("oo.employee_id")}
         AND ${RETURN_TIME_WARNING_SQL}
      UNION ALL
      SELECT lr.employee_id, 'SHORT_NOTICE', ${vnDay("e.used_at")}, 0, 'LEAVE', lr.id
        FROM leave_notice_exceptions e
        JOIN leave_requests lr ON lr.id = e.used_request_id
       WHERE ${inRange("e.used_at")} AND ${ofEmployee("lr.employee_id")}
         AND lr.status NOT IN ('REJECTED', 'CANCELLED')
      UNION ALL
      -- Chỉ tính khi chính chủ đơn huỷ, không tính Kế toán/Trưởng nhóm huỷ hộ.
      SELECT r.employee_id, 'CANCELLED', ${vnDay("h.created_at")}, 0, h.request_type, h.request_id
        FROM request_change_history h
        ${REQUEST_OWNER_JOIN}
       WHERE h.action = 'CANCELLED' AND h.actor_id = r.employee_id AND ${inRange("h.created_at")}
      UNION ALL
      -- Sửa một lần là bình thường: chỉ ghi một dấu hiệu, vào lúc chủ đơn sửa lần thứ hai.
      SELECT r.employee_id, 'EDITED', ${vnDay("h.created_at")}, 0, h.request_type, h.request_id
        FROM request_change_history h
        ${REQUEST_OWNER_JOIN}
       WHERE h.action IN ('UPDATED', 'REVISED') AND h.actor_id = r.employee_id AND ${inRange("h.created_at")}
         AND (SELECT COUNT(*) FROM request_change_history earlier
               WHERE earlier.request_type = h.request_type AND earlier.request_id = h.request_id
                 AND earlier.actor_id = h.actor_id AND earlier.action IN ('UPDATED', 'REVISED')
                 AND earlier.created_at < h.created_at) = 1
      UNION ALL
      SELECT r.employee_id, 'REJECTED', ${vnDay("h.created_at")}, 0, h.request_type, h.request_id
        FROM approval_history h
        ${REQUEST_OWNER_JOIN}
       WHERE h.action = 'REJECTED' AND ${inRange("h.created_at")}
      UNION ALL
      SELECT lr.employee_id, 'NEAR_DAY_OFF', lr.start_date, 0, 'LEAVE', lr.id
        FROM leave_requests lr
       WHERE lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')
         AND lr.start_date BETWEEN $1::date AND $2::date AND ${ofEmployee("lr.employee_id")}
         AND ((lr.start_day_part = 'MORNING' AND ${isDayOff("(lr.start_date - 1)")})
           OR (lr.end_day_part = 'AFTERNOON' AND ${isDayOff("(lr.end_date + 1)")}))
      ) every_signal
      WHERE NOT ($4::jsonb -> 'disabledSignals') ? kind`;
