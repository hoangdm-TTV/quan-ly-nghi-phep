import type { z } from "zod";
import { SHIFT_END, SHIFT_START } from "@/lib/out-office/request-rules";
import type { behaviorSettingsSchema } from "./schemas";

/** Cài đặt trang Đánh giá hành vi, Admin sửa trên web (bảng behavior_settings). */

export type BehaviorSettings = z.infer<typeof behaviorSettingsSchema>;
export type BehaviorThresholds = Pick<BehaviorSettings, "watchThreshold" | "attentionThreshold">;

export const DEFAULT_BEHAVIOR_SETTINGS: BehaviorSettings = {
  watchThreshold: 3,
  attentionThreshold: 5,
  disabledSignals: [],
  startTime: SHIFT_START,
  endTime: SHIFT_END,
  graceMinutes: 5,
  // Các bộ phận làm theo ca riêng: chấm công từ 4–6 giờ sáng, không theo giờ văn phòng.
  excludedSections: ["Bảo vệ", "Bảo vệ VP", "Lái xe", "Lễ tân", "Tạp vụ", "Tạp vụ ĐL"],
  praiseMonths: 2,
  monthlySummary: true,
};

/** Bảng công ghi lẫn "Lái xe", "Lái Xe": so không phân biệt hoa thường. */
export const sectionKey = (name: string) => name.trim().toLocaleLowerCase("vi");
