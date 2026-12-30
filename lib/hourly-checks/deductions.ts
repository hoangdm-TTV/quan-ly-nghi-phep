import "server-only";
import { daysInMonth, isoDateOf } from "@/lib/timesheet/month";
import type { HourlyDeductions } from "@/lib/timesheet/hourly-sheet";
import { getSheetDeductions } from "@/lib/timesheet/tabs";
import type { DayCells } from "@/lib/timesheet/types";
import type { MonthOutings } from "@/lib/timesheet/work-rules";
import { checksByHour, getHourlyAdjustments, getHourlyChecks, getHourlyMembersBetween } from "./queries";
import { missedHours, shiftOf } from "./rules";

type Person = { id: string; user_id: string | null; employee_name: string; days: DayCells[] };

/**
 * Giờ công bị trừ vì thiếu lần chấm theo giờ, theo id dòng chấm công. Ngày đã chấm trên ứng dụng thì tính từ ảnh
 * chấm (hoặc số Admin đã sửa); ngày trước đó lấy số Kế toán ghi trong Google Sheet.
 * `people` phải là cả công ty. Nơi gọi phải kiểm tra quyền.
 */
export async function getHourlyDeductions(
  people: Person[],
  month: string,
  outings: Map<string, MonthOutings> | undefined,
): Promise<Map<string, HourlyDeductions>> {
  const from = isoDateOf(month, 1);
  const to = isoDateOf(month, daysInMonth(month));
  const [deductions, members] = await Promise.all([getSheetDeductions(people, month), getHourlyMembersBetween(from, to)]);
  if (!members.length) return deductions;
  const [checks, adjustments] = await Promise.all([getHourlyChecks(from, to, null), getHourlyAdjustments(from, to)]);
  const keyOf = (item: { user_id: string; work_date: string }) => `${item.user_id} ${item.work_date}`;
  const checksOf = new Map<string, typeof checks>();
  for (const check of checks) {
    const list = checksOf.get(keyOf(check));
    if (list) list.push(check);
    else checksOf.set(keyOf(check), [check]);
  }
  const adjustedOf = new Map(adjustments.map((item) => [keyOf(item), item.deducted_hours]));

  for (const person of people) {
    const userId = person.user_id;
    if (!userId) continue;
    const own = members.filter((member) => member.user_id === userId);
    if (!own.length) continue;
    const result: HourlyDeductions = deductions.get(person.id) ?? new Map();
    person.days.forEach((cells, index) => {
      const day = index + 1;
      const date = isoDateOf(month, day);
      const member = own.find((item) => item.starts_on <= date && (!item.ends_on || item.ends_on >= date));
      if (!member) return;
      const key = keyOf({ user_id: userId, work_date: date });
      const shift = shiftOf(cells);
      const missed = () =>
        shift && member.auto_deduct
          ? missedHours(member.required_hours, checksByHour(checksOf.get(key) ?? []), shift, outings?.get(userId)?.get(day)).length
          : 0;
      result.set(day, { hours: adjustedOf.get(key) ?? missed(), source: "APP" });
    });
    deductions.set(person.id, result);
  }
  return deductions;
}
