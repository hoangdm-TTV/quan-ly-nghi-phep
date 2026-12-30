import type { SlotCheck } from "@/components/hourly-checks/hour-slots";
import type { HourlyCheck } from "./queries";

/** Dạng gọn của một lần chấm, đủ để hiện ô giờ và khung xem ảnh. */
export const toSlotCheck = (check: HourlyCheck): SlotCheck => ({
  id: check.id,
  hour: check.hour,
  minute: check.minute,
  source: check.time_source,
  latitude: check.latitude,
  longitude: check.longitude,
  accuracy: check.accuracy_m,
  delayMinutes: Math.round((check.created_at.getTime() - check.taken_at.getTime()) / 60_000),
});
