/**
 * Lệch giờ so với lịch đã đăng ký của đơn ra ngoài.
 * - Lệch giờ ra/về: chỉ để nhắc nhở nhân viên đi đúng lịch.
 * - Thời gian thực tế (Kế toán chốt) = giờ Kế toán xác nhận về − giờ Bảo vệ xác nhận ra.
 * Các biểu thức SQL dùng alias bảng `oo` (out_office_requests).
 */

const VN_TZ = "'Asia/Ho_Chi_Minh'";

const minutesBetween = (later: string, earlier: string) =>
  `ROUND(EXTRACT(EPOCH FROM ((${later}) - (${earlier}))) / 60)::int`;

/** > 0: ra trễ, < 0: ra sớm. NULL nếu Bảo vệ chưa xác nhận ra. */
export const DEPARTURE_DELTA_SQL = minutesBetween(
  `oo.actual_departure_at AT TIME ZONE ${VN_TZ}`,
  "oo.request_date + oo.start_time",
);

/** > 0: về trễ, < 0: về sớm. NULL nếu Kế toán chưa xác nhận về. */
export const RETURN_DELTA_SQL = minutesBetween(
  `oo.actual_return_at AT TIME ZONE ${VN_TZ}`,
  "oo.request_date + oo.end_time",
);

/** Số phút thực tế ở ngoài. NULL nếu thiếu một trong hai lần xác nhận. */
export const ACTUAL_DURATION_SQL = minutesBetween(
  "oo.actual_return_at",
  "oo.actual_departure_at",
);

/** 3 cột phút dùng chung cho các truy vấn đơn ra ngoài. */
export const OUT_OFFICE_TIME_COLUMNS_SQL = `${DEPARTURE_DELTA_SQL} AS departure_delta_minutes,
      ${RETURN_DELTA_SQL} AS return_delta_minutes,
      ${ACTUAL_DURATION_SQL} AS actual_duration_minutes`;

export function formatMinutesVN(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  const hours = Math.floor(abs / 60);
  const rest = abs % 60;
  if (!hours) return `${rest} phút`;
  return rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`;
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
