const WORKING_PERIODS = [
  [7 * 60 + 30, 11 * 60 + 40],
  [13 * 60 + 15, 18 * 60],
] as const;
export const MAX_LIMITED_OUT_OFFICE_HOURS = 4;

export function parseTimeToMinutes(timeStr: string): number {
  const parts = timeStr.trim().split(":");
  if (parts.length < 2) {
    throw new Error("Định dạng giờ không hợp lệ. Yêu cầu HH:MM.");
  }
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);

  if (
    isNaN(hours) ||
    isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    throw new Error("Giờ hoặc phút không hợp lệ.");
  }

  return hours * 60 + minutes;
}

/**
 * Tính số giờ nằm trong ca làm việc, bỏ qua giờ nghỉ trưa và ngoài ca.
 */
export function calculateEstimatedHours(
  startTimeStr: string,
  endTimeStr: string,
): number {
  const startMinutes = parseTimeToMinutes(startTimeStr);
  const endMinutes = parseTimeToMinutes(endTimeStr);

  if (endMinutes <= startMinutes) {
    throw new Error("Giờ kết thúc phải lớn hơn giờ bắt đầu.");
  }

  const workingMinutes = WORKING_PERIODS.reduce(
    (total, [periodStart, periodEnd]) =>
      total +
      Math.max(
        0,
        Math.min(endMinutes, periodEnd) - Math.max(startMinutes, periodStart),
      ),
    0,
  );
  const hours = workingMinutes / 60;

  // Làm tròn 2 chữ số thập phân
  return Math.round(hours * 100) / 100;
}
