import { addDays } from "@/lib/date-time";
import { daysBetween } from "@/lib/reports/period";
import { isScored, type SignalKind } from "./signals";

/** Ghi chú nhắc nhở: Admin đã trao đổi với nhân viên. Dùng được cả ở server và client. */

export const MAX_NOTE_LENGTH = 500;

/** So tối đa bấy nhiêu ngày trước và sau lần trao đổi. */
export const COMPARE_DAYS = 30;
/** Ít ngày hơn thì chưa nói lên điều gì. */
const MIN_COMPARE_DAYS = 7;

export type NoteEffect = { days: number; before: number; after: number };

/**
 * Số dấu hiệu trong cùng số ngày trước và sau lần trao đổi (không tính chính ngày đó).
 * null: chưa đủ ngày để so.
 */
export function noteEffect(
  events: Array<{ kind: SignalKind; day: string }>,
  talkedOn: string,
  today: string,
): NoteEffect | null {
  // Hôm nay chưa hết ngày nên không tính.
  const days = Math.min(COMPARE_DAYS, daysBetween(talkedOn, today) - 1);
  if (days < MIN_COMPARE_DAYS) return null;
  const count = (from: string, to: string) =>
    events.filter(({ kind, day }) => isScored(kind) && day >= from && day <= to).length;
  return {
    days,
    before: count(addDays(talkedOn, -days), addDays(talkedOn, -1)),
    after: count(addDays(talkedOn, 1), addDays(talkedOn, days)),
  };
}
