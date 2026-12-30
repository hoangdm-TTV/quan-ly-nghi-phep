import type { StatusTone } from "@/lib/requests/status-display";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";
import type { BehaviorThresholds } from "./settings";

/** Dấu hiệu được tính vào mức đánh giá, theo thứ tự hiển thị. */
export const SCORED_SIGNALS = [
  "LATE_ARRIVAL",
  "EARLY_DEPARTURE",
  "LATE_NO_REQUEST",
  "EARLY_NO_REQUEST",
  "LATE_RETURN",
  "SHORT_NOTICE",
  "CANCELLED",
  "EDITED",
  "REJECTED",
  "PHOTO_ISSUE",
] as const;

export type ScoredSignal = (typeof SCORED_SIGNALS)[number];
/** NEAR_DAY_OFF chỉ để tham khảo: nghỉ sát Chủ nhật/ngày lễ là quyền của nhân viên. */
export type SignalKind = ScoredSignal | "NEAR_DAY_OFF";

export const SIGNAL_LABELS: Record<SignalKind, string> = {
  LATE_ARRIVAL: "Đi muộn",
  EARLY_DEPARTURE: "Về sớm",
  LATE_NO_REQUEST: "Đi muộn không làm đơn",
  EARLY_NO_REQUEST: "Về sớm không làm đơn",
  LATE_RETURN: "Ra ngoài về trễ",
  SHORT_NOTICE: "Xin nghỉ gấp",
  CANCELLED: "Hủy đơn đã duyệt",
  EDITED: "Sửa một đơn nhiều lần",
  REJECTED: "Bị từ chối",
  PHOTO_ISSUE: "Ảnh xác nhận về thiếu giờ hoặc lệch giờ",
  NEAR_DAY_OFF: "Nghỉ sát Chủ nhật/ngày lễ",
};

export const SIGNAL_GROUPS: Array<{ label: string; color: string; kinds: ScoredSignal[] }> = [
  { label: "Giờ giấc", color: "bg-emerald-600", kinds: ["LATE_ARRIVAL", "EARLY_DEPARTURE", "LATE_RETURN"] },
  { label: "Không làm đơn", color: "bg-rose-500", kinds: ["LATE_NO_REQUEST", "EARLY_NO_REQUEST"] },
  { label: "Nghỉ gấp", color: "bg-amber-500", kinds: ["SHORT_NOTICE"] },
  { label: "Làm đơn", color: "bg-blue-500", kinds: ["CANCELLED", "EDITED", "REJECTED", "PHOTO_ISSUE"] },
];

export const BEHAVIOR_LEVELS = ["ATTENTION", "WATCH", "NORMAL"] as const;
export type BehaviorLevel = (typeof BEHAVIOR_LEVELS)[number];

export const LEVEL_DISPLAY: Record<BehaviorLevel, { label: string; tone: StatusTone }> = {
  ATTENTION: { label: "Cần chú ý", tone: "danger" },
  WATCH: { label: "Theo dõi", tone: "warning" },
  NORMAL: { label: "Bình thường", tone: "neutral" },
};

export type SignalCount = { kind: SignalKind; month: string; count: number; minutes: number };

export type BehaviorSummary = {
  level: BehaviorLevel;
  /** Tổng dấu hiệu được tính trong cả kỳ. */
  total: number;
  counts: Partial<Record<SignalKind, number>>;
  lateReturnMinutes: number;
};

export const isScored = (kind: SignalKind): kind is ScoredSignal => kind !== "NEAR_DAY_OFF";

export function levelOf(
  signalsInMonth: number,
  { watchThreshold, attentionThreshold }: BehaviorThresholds,
): BehaviorLevel {
  if (signalsInMonth >= attentionThreshold) return "ATTENTION";
  return signalsInMonth >= watchThreshold ? "WATCH" : "NORMAL";
}

/**
 * Xếp mức theo nhóm `month` có nhiều dấu hiệu nhất. Kỳ tới 31 ngày thì mọi dòng mang cùng `month`
 * (tuần vắt qua hai tháng vẫn đếm chung); kỳ dài hơn thì theo tháng, để ngưỡng luôn là "mỗi tháng".
 */
export function summarizeSignals(rows: SignalCount[], thresholds: BehaviorThresholds): BehaviorSummary {
  const counts: BehaviorSummary["counts"] = {};
  const months = new Map<string, number>();
  let total = 0;
  let lateReturnMinutes = 0;
  for (const { kind, month, count, minutes } of rows) {
    counts[kind] = (counts[kind] ?? 0) + count;
    if (kind === "LATE_RETURN") lateReturnMinutes += minutes;
    if (!isScored(kind)) continue;
    total += count;
    months.set(month, (months.get(month) ?? 0) + count);
  }
  return { level: levelOf(Math.max(0, ...months.values()), thresholds), total, counts, lateReturnMinutes };
}

/** "Đi muộn 5 lần, ra ngoài về trễ 3 lần (tổng 1 giờ 10 phút)"; "" nếu không có dấu hiệu nào. */
export function describeSignals({ counts, lateReturnMinutes }: BehaviorSummary): string {
  const text = SCORED_SIGNALS.filter((kind) => counts[kind])
    .map((kind) => {
      const total = kind === "LATE_RETURN" ? ` (tổng ${formatMinutesVN(lateReturnMinutes)})` : "";
      return `${SIGNAL_LABELS[kind].toLocaleLowerCase("vi")} ${counts[kind]} lần${total}`;
    })
    .join(", ");
  return text.charAt(0).toLocaleUpperCase("vi") + text.slice(1);
}
