/** Luật chấm công theo giờ. Dùng được cả ở server và client. */
import { isClockTime } from "@/lib/timesheet/cells";
import type { DayCells } from "@/lib/timesheet/types";
import type { DayOutings, Session } from "@/lib/timesheet/work-rules";

/** Phải chấm trong 15 phút đầu của giờ, như Kế toán vẫn kiểm tra trên Google Sheet. */
export const ON_TIME_MINUTES = 15;

/** Giữ ảnh chừng này tháng: lương trả chậm khoảng 2 tháng nên phải còn ảnh để đối chiếu. */
export const PHOTO_RETENTION_MONTHS = 6;

export type HourlyGroup = "SECURITY" | "RECEPTION" | "SERVICE" | "MANAGEMENT";

/** Giờ chấm mẫu của từng nhóm; Admin sửa được cho từng người. */
export const HOURLY_GROUPS: Record<HourlyGroup, { label: string; hours: number[]; autoDeduct: boolean }> = {
  SECURITY: { label: "Bảo vệ", hours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17], autoDeduct: true },
  RECEPTION: { label: "Lễ tân", hours: [8, 9, 10, 11, 12, 14, 15, 16, 17], autoDeduct: true },
  SERVICE: { label: "Dịch vụ, Điện nước, Kiểm tra", hours: [8, 9, 10, 11, 14, 15, 16, 17], autoDeduct: true },
  // Quản lý hay đi lại giữa các nơi nên thiếu lần chấm chưa chắc là lỗi: Admin xem rồi mới trừ.
  MANAGEMENT: { label: "Phòng quản lý", hours: [8, 9, 10, 11, 14, 15, 16, 17], autoDeduct: false },
};

export const hourLabel = (hour: number) => `${hour}h`;
export const clockLabel = (hour: number, minute: number) =>
  `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

/** Lần chấm của từng giờ trong ngày: giờ → phút. */
export type ChecksByHour = ReadonlyMap<number, number>;
export type SlotStatus = "ON_TIME" | "LATE" | "NONE";

export function slotStatus(minute: number | undefined): SlotStatus {
  if (minute === undefined) return "NONE";
  return minute <= ON_TIME_MINUTES ? "ON_TIME" : "LATE";
}

/** Giờ vào, giờ ra trong ngày (phút từ 0 giờ); thiếu một lần hoặc ca qua đêm thì null. */
export function shiftOf(cells: DayCells | undefined): Session | null {
  const [start, end] = (cells ?? []).slice(0, 2).map((value) => {
    if (!isClockTime(value)) return NaN;
    const [hour, minute] = value.split(":").map(Number);
    return hour * 60 + minute;
  });
  return end > start ? [start, end] : null;
}

/**
 * Các giờ phải chấm mà không chấm, hoặc chấm muộn. Chỉ xét giờ có mặt trọn 15 phút đầu theo giờ vào/ra, nên phần
 * đi muộn, về sớm không bị tính thêm ở đây. Giờ đang ra ngoài có đơn cũng bỏ qua: việc công thì không trừ, việc
 * riêng thì luật đã trừ rồi.
 */
export function missedHours(requiredHours: number[], checks: ChecksByHour, shift: Session, outings?: DayOutings): number[] {
  const away = outings ? [...outings.work, ...outings.personal] : [];
  return requiredHours.filter((hour) => {
    const from = hour * 60;
    const to = from + ON_TIME_MINUTES;
    if (shift[0] > from || shift[1] < to) return false;
    if (away.some(([start, end]) => start < to && end > from)) return false;
    return slotStatus(checks.get(hour)) !== "ON_TIME";
  });
}
