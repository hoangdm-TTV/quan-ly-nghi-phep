/**
 * Số liệu sử dụng ẩn danh của hai form tạo đơn: không lưu người dùng, IP, nội dung đơn hay
 * giờ phút (chỉ lưu ngày) nên không ghép ngược lại được với đơn cụ thể qua thời điểm gửi.
 */
export const USAGE_EVENTS = ["FORM_OPEN", "SUBMIT_OK", "SUBMIT_REJECTED", "SUBMIT_FAILED"] as const;
export const USAGE_FORMS = ["LEAVE", "OUT_OFFICE"] as const;
export const USAGE_DEVICES = ["IPHONE_APP", "IPHONE_WEB", "ANDROID_APP", "ANDROID_WEB", "COMPUTER"] as const;

export type UsageForm = (typeof USAGE_FORMS)[number];
export type UsageDevice = (typeof USAGE_DEVICES)[number];

export type UsageEvent = {
  event: (typeof USAGE_EVENTS)[number];
  form: UsageForm;
  device: UsageDevice;
  /** Từ lúc mở form tới lúc gửi thành công. */
  durationSeconds?: number;
};

export function detectUsageDevice(userAgent: string, isInstalled: boolean): UsageDevice {
  if (/iPhone|iPad|iPod/.test(userAgent)) return isInstalled ? "IPHONE_APP" : "IPHONE_WEB";
  if (/Android/.test(userAgent)) return isInstalled ? "ANDROID_APP" : "ANDROID_WEB";
  return "COMPUTER";
}
