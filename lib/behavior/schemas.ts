import { z } from "zod";
import { isRealDate } from "@/lib/validation/date";
import { MAX_NOTE_LENGTH } from "./notes";
import { SCORED_SIGNALS } from "./signals";

/** Kiểm tra dữ liệu ở máy chủ. Component client không import file này, để zod không vào gói tải về. */

const wholeNumber = (label: string, min: number, max: number) => {
  const message = `${label} phải là số nguyên từ ${min} đến ${max}.`;
  return z.coerce.number({ error: message }).int(message).min(min, message).max(max, message);
};
const clockTime = (label: string) =>
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, `${label} không hợp lệ.`);

export const behaviorSettingsSchema = z
  .object({
    /** Số dấu hiệu trong MỘT tháng để lên mức Theo dõi / Cần chú ý. */
    watchThreshold: wholeNumber("Ngưỡng Theo dõi", 1, 100),
    attentionThreshold: wholeNumber("Ngưỡng Cần chú ý", 1, 100),
    disabledSignals: z.array(z.enum(SCORED_SIGNALS)),
    startTime: clockTime("Giờ vào"),
    endTime: clockTime("Giờ ra"),
    /** Lệch tới bấy nhiêu phút thì chưa tính. */
    graceMinutes: wholeNumber("Số phút cho phép lệch", 0, 120),
    /** Bộ phận (theo bảng công) không đối chiếu giờ chấm công. */
    excludedSections: z.array(z.string().trim().min(1).max(100)).max(200),
    /** Số tháng liên tiếp không có dấu hiệu để vào phần Làm tốt. */
    praiseMonths: wholeNumber("Số tháng làm tốt", 1, 12),
    monthlySummary: z.boolean(),
  })
  .refine((value) => value.watchThreshold < value.attentionThreshold, {
    message: "Ngưỡng Cần chú ý phải lớn hơn ngưỡng Theo dõi.",
  })
  .refine((value) => value.startTime < value.endTime, { message: "Giờ ra phải sau giờ vào." });

const dateField = (message: string) => z.string().refine(isRealDate, message);

export const noteSchema = (today: string) =>
  z
    .object({
      userId: z.string().uuid("Không tìm thấy nhân viên."),
      talkedOn: dateField("Hãy chọn ngày đã trao đổi."),
      reason: z.string().trim().min(1, "Hãy ghi lý do trao đổi.")
        .max(MAX_NOTE_LENGTH, `Lý do tối đa ${MAX_NOTE_LENGTH} ký tự.`),
      reviewOn: dateField("Ngày hẹn xem lại không hợp lệ.").nullable(),
    })
    .refine(({ talkedOn }) => talkedOn >= "2020-01-01" && talkedOn <= today, {
      message: "Ngày trao đổi không được ở tương lai.",
    })
    .refine(({ talkedOn, reviewOn }) => !reviewOn || reviewOn > talkedOn, {
      message: "Ngày hẹn xem lại phải sau ngày trao đổi.",
    });
