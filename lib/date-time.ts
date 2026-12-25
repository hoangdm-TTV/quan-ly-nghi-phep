const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

/** Định dạng ngày giờ thống nhất toàn app: "HH:mm DD/MM/YYYY" (giờ Việt Nam). */
export function formatDateTimeVN(value: string | Date | number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: VIETNAM_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${pick("hour")}:${pick("minute")} ${pick("day")}/${pick("month")}/${pick("year")}`;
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
 * "DD/MM/YYYY", hoặc "HH:mm DD/MM/YYYY" nếu có giờ; không qua Date để tránh lệch múi giờ.
 */
export function formatIsoDateVN(value: string | null | undefined): string {
  if (!value) return "";
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return value;
  const [, year, month, day, time] = match;
  return `${time ? `${time} ` : ""}${day}/${month}/${year}`;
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

/** Như formatIsoDateVN nhưng hiện "—" khi chưa có ngày. */
export function formatIsoDateOrDash(value: string | null | undefined): string {
  return formatIsoDateVN(value) || "—";
}

/** Cộng/trừ số ngày vào "yyyy-mm-dd" (tính theo UTC nên không lệch múi giờ). */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Số theo kiểu Việt Nam (1.234,5), mặc định tối đa 1 chữ số thập phân. */
export function formatNumber(value: number, maximumFractionDigits = 1): string {
  return value.toLocaleString("vi-VN", { maximumFractionDigits });
}

export { VIETNAM_TIME_ZONE };
