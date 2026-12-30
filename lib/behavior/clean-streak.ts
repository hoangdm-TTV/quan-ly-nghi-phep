import { shiftMonth } from "./period";
import type { EmployeeRecord } from "./queries";

/** Chỉ xét lùi tối đa bấy nhiêu tháng. */
export const MAX_STREAK_MONTHS = 12;

export type CleanStreak = {
  employeeId: string;
  /** Số tháng trọn vẹn liên tiếp không có dấu hiệu, tính tới hết tháng trước. */
  months: number;
  /** YYYY-MM */
  since: string;
  /** Trong số đó, bao nhiêu tháng có giờ chấm công để đối chiếu. */
  checkedMonths: number;
};

/** Tháng đang dở chưa được cộng, nhưng có dấu hiệu trong tháng này thì chuỗi đứt. */
export function cleanStreakOf(record: EmployeeRecord, today: string): CleanStreak {
  const thisMonth = today.slice(0, 7);
  const oldest = shiftMonth(thisMonth, -MAX_STREAK_MONTHS);
  // Tháng tạo tài khoản và tháng có dấu hiệu cuối cùng đều không trọn vẹn: tính từ tháng sau đó.
  const since = [oldest, shiftMonth(record.joined_on.slice(0, 7), 1)]
    .concat(record.last_signal ? shiftMonth(record.last_signal.slice(0, 7), 1) : [])
    .reduce((latest, month) => (month > latest ? month : latest));
  let months = 0;
  while (shiftMonth(since, months) < thisMonth) months += 1;
  return {
    employeeId: record.employee_id,
    months,
    since,
    checkedMonths: record.attendance_months.filter((month) => month >= since && month < thisMonth).length,
  };
}
