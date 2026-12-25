/** Quy tắc dùng chung khi tạo và sửa đơn nghỉ. Hàm thuần: không đọc DB. */
import type { LeavePeriod } from "./day-part";
import { getVietnamDateOnly } from "./notice-period";

export type LeavePeriodInput = {
  startDate: string;
  endDate: string;
  startDayPart: LeavePeriod;
  endDayPart: LeavePeriod;
};

/** Đơn dài nhất cho phép (đủ cho nghỉ thai sản 6 tháng). */
const MAX_LEAVE_SPAN_DAYS = 366;

function isSunday(date: string): boolean {
  return new Date(`${date}T00:00:00.000Z`).getUTCDay() === 0;
}

/**
 * Chặn khoảng ngày bất thường trước khi tính số ngày nghỉ (hàm tính lặp từng
 * ngày, nên khoảng 0001→9999 sẽ treo máy chủ). Chỉ nhận năm trước → năm sau.
 */
function getRangeError(startDate: string, endDate: string, now: Date): string | null {
  const currentYear = Number(getVietnamDateOnly(now).slice(0, 4));
  if (
    Number(startDate.slice(0, 4)) < currentYear - 1 ||
    Number(endDate.slice(0, 4)) > currentYear + 1
  ) {
    return `Chỉ tạo đơn nghỉ trong khoảng năm ${currentYear - 1}–${currentYear + 1}.`;
  }
  const spanDays =
    (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) /
      86_400_000 +
    1;
  if (spanDays > MAX_LEAVE_SPAN_DAYS) {
    return `Một đơn nghỉ tối đa ${MAX_LEAVE_SPAN_DAYS} ngày.`;
  }
  return null;
}

/** Lỗi của khoảng ngày/buổi nghỉ, hoặc null nếu hợp lệ. */
export function getLeavePeriodError(
  { startDate, endDate, startDayPart, endDayPart }: LeavePeriodInput,
  now = new Date(),
): string | null {
  if (endDate < startDate) return "Ngày kết thúc không được trước ngày bắt đầu.";
  const rangeError = getRangeError(startDate, endDate, now);
  if (rangeError) return rangeError;
  if (
    startDate === endDate &&
    startDayPart === "AFTERNOON" &&
    endDayPart === "MORNING" &&
    !isSunday(startDate)
  ) {
    return "Buổi kết thúc không thể trước buổi bắt đầu trong cùng ngày.";
  }
  return null;
}

/**
 * Số ngày nghỉ (đã trừ Chủ nhật, ngày lễ) có nộp được không. Đơn 0 ngày chỉ
 * chấp nhận khi xin nghỉ đúng một ngày Chủ nhật.
 */
export function isLeaveDurationAllowed(
  { startDate, endDate }: Pick<LeavePeriodInput, "startDate" | "endDate">,
  durationDays: number,
): boolean {
  return (
    durationDays > 0 ||
    (durationDays === 0 && startDate === endDate && isSunday(startDate))
  );
}

/** Có đơn nào trong `existing` trùng ít nhất một ngày với khoảng nghỉ (tính cả hai đầu). */
export function hasOverlappingLeave(
  existing: readonly { start_date: string; end_date: string }[],
  { startDate, endDate }: Pick<LeavePeriodInput, "startDate" | "endDate">,
): boolean {
  return existing.some(
    (leave) => leave.start_date <= endDate && leave.end_date >= startDate,
  );
}

export type LeaveBalance = {
  entitled_days: number;
  used_days: number;
  pending_days: number;
};

/**
 * Số ngày phép còn lại nếu KHÔNG đủ cho `durationDays`, hoặc null nếu đủ.
 * Nhân viên chưa được khai hạn mức trong năm (`balance` rỗng) thì không giới hạn.
 */
export function getInsufficientBalance(
  balance: LeaveBalance | undefined,
  durationDays: number,
): { remainingDays: number } | null {
  if (!balance) return null;
  const { entitled_days, used_days, pending_days } = balance;
  if (used_days + pending_days + durationDays <= entitled_days) return null;
  return { remainingDays: Math.max(0, entitled_days - used_days - pending_days) };
}

/** Năm tính hạn mức của đơn: theo ngày bắt đầu nghỉ. */
export function getLeaveYear(startDate: string): number {
  return Number(startDate.slice(0, 4));
}
