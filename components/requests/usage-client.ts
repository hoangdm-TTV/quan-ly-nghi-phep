import { isInstalledApp } from "@/components/notifications/push-client";
import { detectUsageDevice, type UsageEvent } from "@/lib/usage/events";

/** Gửi số liệu ẩn danh; không chờ và không bao giờ báo lỗi ra giao diện. */
export function sendUsageEvent(event: Omit<UsageEvent, "device">) {
  const device = detectUsageDevice(window.navigator.userAgent, isInstalledApp());
  // keepalive: trang chuyển ngay sau khi gửi đơn vẫn gửi xong.
  void fetch("/api/usage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...event, device }),
    keepalive: true,
  }).catch(() => undefined);
}
