/**
 * Lệch giờ so với lịch đã đăng ký của đơn ra ngoài.
 * - Lệch giờ ra/về: chỉ để nhắc nhở nhân viên đi đúng lịch.
 * - Thời gian thực tế (Kế toán chốt) = giờ Kế toán xác nhận về − giờ Bảo vệ xác nhận ra.
 * Các biểu thức SQL dùng alias bảng `oo` (out_office_requests).
 */

const VN_TZ = "'Asia/Ho_Chi_Minh'";

const minutesBetween = (later: string, earlier: string) =>
  `ROUND(EXTRACT(EPOCH FROM ((${later}) - (${earlier}))) / 60)::int`;

/** Đầu giờ hành chính. */
const OFFICE_START_TIME = "07:30";

/**
 * Đơn cũ có giờ đăng ký nằm trọn trước giờ làm là do nhập nhầm (12:09 trưa thành 00:09, 13:53 thành 01:53):
 * không so lệch giờ với giờ đó, nếu không sẽ ra "về trễ 12 giờ". Đơn mới đã bị chặn lúc gửi.
 */
const HAS_VALID_SCHEDULE_SQL = `(oo.end_time > TIME '${OFFICE_START_TIME}')`;
const ifValidSchedule = (sql: string) => `(CASE WHEN ${HAS_VALID_SCHEDULE_SQL} THEN ${sql} END)`;

/** > 0: ra trễ, < 0: ra sớm. NULL nếu Bảo vệ chưa xác nhận ra hoặc giờ đăng ký bị nhập nhầm. */
export const DEPARTURE_DELTA_SQL = ifValidSchedule(
  minutesBetween(`oo.actual_departure_at AT TIME ZONE ${VN_TZ}`, "oo.request_date + oo.start_time"),
);

/** Hết giờ hành chính: sau mốc này là tăng ca, không tính về muộn (OT-01). */
export const OFFICE_END_TIME = "18:00";
/** Ảnh Timemark: giờ chụp lệch giờ tải quá số phút này thì cảnh báo. */
export const PHOTO_GAP_WARNING_MINUTES = 30;

/** Giờ chụp EXIF hợp lệ: có, không trước giờ ra, không sau giờ tải. */
const PHOTO_TAKEN_VALID_SQL = `(oo.return_method = 'PHOTO'
        AND oo.return_photo_taken_at IS NOT NULL
        AND (oo.actual_departure_at IS NULL OR oo.return_photo_taken_at >= oo.actual_departure_at)
        AND oo.return_photo_taken_at <= oo.actual_return_at)`;

/**
 * Giờ về dùng để tính (timestamptz):
 * đơn tải ảnh → giờ chụp EXIF nếu hợp lệ, ngược lại giờ tải; đơn Kế toán xác nhận → giờ Kế toán chốt.
 */
export const RETURN_AT_SQL = `(CASE WHEN ${PHOTO_TAKEN_VALID_SQL}
        THEN oo.return_photo_taken_at ELSE oo.actual_return_at END)`;

const RETURN_LOCAL_SQL = `(${RETURN_AT_SQL} AT TIME ZONE ${VN_TZ})`;
const OFFICE_END_SQL = `(oo.request_date + TIME '${OFFICE_END_TIME}')`;

/** > 0: về trễ, < 0: về sớm (so với giờ đăng ký). NULL nếu chưa xác nhận về hoặc giờ đăng ký bị nhập nhầm. */
export const RETURN_DELTA_SQL = ifValidSchedule(
  minutesBetween(RETURN_LOCAL_SQL, "oo.request_date + oo.end_time"),
);

/** Về trễ có tính vào thống kê: sau giờ đăng ký và không muộn hơn 18:00. */
export const IS_LATE_RETURN_SQL = `(${RETURN_AT_SQL} IS NOT NULL AND ${HAS_VALID_SCHEDULE_SQL}
        AND ${RETURN_LOCAL_SQL} > (oo.request_date + oo.end_time)
        AND ${RETURN_LOCAL_SQL} <= ${OFFICE_END_SQL})`;

/** Về đúng giờ hoặc sau 18:00 (không tính về muộn). */
export const IS_NOT_LATE_RETURN_SQL = `(${RETURN_AT_SQL} IS NOT NULL AND ${HAS_VALID_SCHEDULE_SQL} AND NOT ${IS_LATE_RETURN_SQL})`;

/**
 * Phút tăng ca của đơn ra ngoài: từ max(18:00, giờ ra) đến giờ về,
 * tối đa `u.overtime_cap_minutes`. Truy vấn phải JOIN users với alias `u`.
 */
export const OVERTIME_MINUTES_SQL = `(CASE
        WHEN oo.request_kind = 'OUTING' AND ${RETURN_AT_SQL} IS NOT NULL THEN
          LEAST(COALESCE(u.overtime_cap_minutes, 60), GREATEST(0, ${minutesBetween(
            RETURN_LOCAL_SQL,
            `GREATEST(${OFFICE_END_SQL}, COALESCE(oo.actual_departure_at AT TIME ZONE ${VN_TZ}, ${OFFICE_END_SQL}))`,
          )}))
        ELSE 0 END)`;

/** Đơn tải ảnh không có giờ chụp hợp lệ, hoặc giờ chụp lệch giờ tải > 30 phút. */
export const RETURN_TIME_WARNING_SQL = `(oo.return_method = 'PHOTO' AND (
        NOT ${PHOTO_TAKEN_VALID_SQL}
        OR oo.actual_return_at - oo.return_photo_taken_at > INTERVAL '${PHOTO_GAP_WARNING_MINUTES} minutes'))`;

/** Số phút thực tế ở ngoài. NULL nếu thiếu một trong hai lần xác nhận. */
export const ACTUAL_DURATION_SQL = minutesBetween(
  RETURN_AT_SQL,
  "oo.actual_departure_at",
);

/** Cột dùng chung cho các truy vấn đơn ra ngoài (cần JOIN users AS u). */
export const OUT_OFFICE_TIME_COLUMNS_SQL = `${DEPARTURE_DELTA_SQL} AS departure_delta_minutes,
      ${RETURN_DELTA_SQL} AS return_delta_minutes,
      ${ACTUAL_DURATION_SQL} AS actual_duration_minutes,
      TO_CHAR(${RETURN_LOCAL_SQL}, 'YYYY-MM-DD HH24:MI') AS effective_return_at,
      ${IS_LATE_RETURN_SQL} AS return_counted_late,
      ${OVERTIME_MINUTES_SQL} AS overtime_minutes,
      COALESCE(u.overtime_cap_minutes, 60) AS overtime_cap_minutes,
      ${RETURN_TIME_WARNING_SQL} AS return_time_warning`;

export function formatMinutesVN(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  const hours = Math.floor(abs / 60);
  const rest = abs % 60;
  if (!hours) return `${rest} phút`;
  return rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`;
}

/** "Tăng ca 45 phút" / "Tăng ca 1 giờ (tối đa)"; null nếu không có. */
export function describeOvertime(
  minutes: number | null | undefined,
  cap: number | null | undefined,
): string | null {
  const value = Number(minutes || 0);
  if (!value) return null;
  const reachedCap = cap !== null && cap !== undefined && value >= Number(cap);
  return `Tăng ca ${formatMinutesVN(value)}${reachedCap ? " (tối đa)" : ""}`;
}

export type DeviationTone = "late" | "early" | "on-time";

export interface DeviationLabel {
  text: string;
  tone: DeviationTone;
}

/** Ví dụ: ("Ra", 15) → "Ra trễ 15 phút"; ("Về", -5) → "Về sớm 5 phút"; 0 → "Ra đúng giờ". */
export function describeDeviation(
  prefix: "Ra" | "Về",
  minutes: number | null | undefined,
): DeviationLabel | null {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) return null;
  const value = Number(minutes);
  if (value === 0) return { text: `${prefix} đúng giờ`, tone: "on-time" };
  return value > 0
    ? { text: `${prefix} trễ ${formatMinutesVN(value)}`, tone: "late" }
    : { text: `${prefix} sớm ${formatMinutesVN(value)}`, tone: "early" };
}
