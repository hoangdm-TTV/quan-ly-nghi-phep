const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

export function formatDateTimeVN(value: string | Date | number): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: VIETNAM_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export function formatDateVN(value: string | Date | number): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: VIETNAM_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/;

/**
 * Đổi chuỗi ngày từ database ("yyyy-mm-dd" hoặc "yyyy-mm-dd HH:mm") sang
 * "dd/mm/yyyy" (kèm giờ nếu có) mà không qua Date để tránh lệch múi giờ.
 */
export function formatIsoDateVN(value: string | null | undefined): string {
  if (!value) return "";
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return value;
  const [, year, month, day, time] = match;
  return `${day}/${month}/${year}${time ? ` ${time}` : ""}`;
}

/** Hiển thị khoảng ngày "dd/mm/yyyy → dd/mm/yyyy" (gộp nếu trùng ngày). */
export function formatIsoDateRangeVN(
  startDate: string,
  endDate: string,
  separator = " → ",
): string {
  if (!endDate || startDate === endDate) return formatIsoDateVN(startDate);
  return `${formatIsoDateVN(startDate)}${separator}${formatIsoDateVN(endDate)}`;
}

/** Đổi "dd/mm/yyyy" sang "yyyy-mm-dd"; trả về "" nếu không phải ngày thật. */
export function parseVNDateToIso(value: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return "";
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const date = new Date(`${iso}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso)
    ? iso
    : "";
}

export { VIETNAM_TIME_ZONE };
