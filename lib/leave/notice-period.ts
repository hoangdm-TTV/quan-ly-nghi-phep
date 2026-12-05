const NOTICE_DAYS = 3;
const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

export function getVietnamDateOnly(now = new Date()): string {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VIETNAM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(dateParts.find((part) => part.type === "year")?.value);
  const month = Number(dateParts.find((part) => part.type === "month")?.value);
  const day = Number(dateParts.find((part) => part.type === "day")?.value);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getMinimumLeaveStartDate(now = new Date()): string {
  const [year, month, day] = getVietnamDateOnly(now).split("-").map(Number);
  const minimumDate = new Date(Date.UTC(year, month - 1, day + NOTICE_DAYS));
  return minimumDate.toISOString().slice(0, 10);
}

export function isWithinLeaveNoticePeriod(
  leaveStartDate: string,
  now = new Date(),
): boolean {
  return leaveStartDate < getMinimumLeaveStartDate(now);
}
