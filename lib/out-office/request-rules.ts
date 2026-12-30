/** Quy tắc dùng chung của các action ra ngoài / đi muộn / về sớm. Hàm thuần: không đọc DB. */
import { MAX_LIMITED_OUT_OFFICE_HOURS } from "./calculator";
import type { OutOfficeReasonType, OutOfficeRequestKind } from "./workflow";

export const SHIFT_START = "07:30";
export const SHIFT_END = "18:00";

export const HOUR_LIMIT_ERROR =
  "Đơn việc riêng, đi muộn hoặc về sớm không được vượt quá 4 giờ làm việc. Giờ nghỉ trưa và ngoài ca không tính.";

/** Khung giờ không có phút làm việc nào, thường do nhập nhầm giờ chiều thành giờ sáng. */
export const NO_WORKING_HOURS_ERROR =
  "Khung giờ này nằm ngoài giờ làm (07:30–11:40, 13:15–18:00). Hãy kiểm tra lại, ví dụ 1 giờ chiều là 13:00.";

/** Chỉ đơn ra ngoài có mục đích; trả undefined nếu đơn ra ngoài chưa chọn. */
export function resolveReasonType(
  requestKind: OutOfficeRequestKind,
  submitted: "WORK" | "PERSONAL" | undefined,
): OutOfficeReasonType | undefined {
  return requestKind === "OUTING" ? submitted : "NOT_APPLICABLE";
}

/** Lúc tạo: đi muộn phải bắt đầu từ đầu ca, về sớm phải kết thúc ở cuối ca. */
export function isFixedTimeFrameValid(
  requestKind: OutOfficeRequestKind,
  startTime: string,
  endTime: string,
): boolean {
  if (requestKind === "LATE_ARRIVAL") return startTime === SHIFT_START;
  if (requestKind === "EARLY_DEPARTURE") return endTime === SHIFT_END;
  return true;
}

/** Chỉ đơn ra ngoài vì việc công không bị giới hạn số giờ. */
export function exceedsHourLimit(
  requestKind: OutOfficeRequestKind,
  reasonType: OutOfficeReasonType,
  hours: number,
): boolean {
  return (
    (requestKind !== "OUTING" || reasonType === "PERSONAL") &&
    hours > MAX_LIMITED_OUT_OFFICE_HOURS
  );
}

/** Giờ về Kế toán nhập lệch lúc bấm quá mức này thì bắt buộc ghi lý do. */
const RETURN_TIME_EDIT_TOLERANCE_MS = 5 * 60_000;
/** Đồng hồ máy người dùng được nhanh hơn máy chủ tối đa chừng này. */
const CLOCK_SKEW_MS = 60_000;

/**
 * Giờ về Kế toán nhập ("yyyy-mm-ddTHH:mm", giờ VN) khi xác nhận muộn.
 * `returnAt` null = lấy lúc bấm (bỏ trống, hoặc lệch không đáng kể).
 */
export function resolveReturnTime(
  returnTimeInput: string,
  comment: string | null,
  now = Date.now(),
): { error: string } | { returnAt: Date | null; comment: string | null } {
  if (!returnTimeInput) return { returnAt: null, comment };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(returnTimeInput)) {
    return { error: "Giờ về không hợp lệ." };
  }
  const returnAt = new Date(`${returnTimeInput}:00+07:00`);
  if (Number.isNaN(returnAt.getTime())) return { error: "Giờ về không hợp lệ." };
  if (returnAt.getTime() > now + CLOCK_SKEW_MS) {
    return { error: "Giờ về không được muộn hơn thời điểm hiện tại." };
  }
  if (now - returnAt.getTime() <= RETURN_TIME_EDIT_TOLERANCE_MS) {
    return { returnAt: null, comment };
  }
  if (!comment) {
    return { error: "Vui lòng ghi lý do khi chỉnh giờ về khác thời điểm xác nhận." };
  }
  return {
    returnAt,
    comment: `Giờ về được ghi nhận lúc ${returnTimeInput.replace("T", " ")}. Lý do: ${comment}`,
  };
}
