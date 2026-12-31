/** Các bước bật thông báo đẩy trên trình duyệt, dùng chung cho nút ở menu và lời nhắc bật. */

/** Bắn trên `window` khi vừa bật xong, để các nút bật thông báo khác cập nhật theo. */
export const PUSH_ENABLED_EVENT = "push-notifications-enabled";

export function isIosDevice() {
  return /iPad|iPhone|iPod/.test(window.navigator.userAgent);
}

/** iPhone chỉ nhận thông báo đẩy từ iOS 16.4, và khi đã thêm ứng dụng vào màn hình chính. */
export function iosCanReceivePush(userAgent: string) {
  const version = /OS (\d+)_(\d+)/.exec(userAgent);
  if (!version) return false;
  const [major, minor] = [Number(version[1]), Number(version[2])];
  return major > 16 || (major === 16 && minor >= 4);
}

/** Đang mở như ứng dụng đã thêm vào màn hình chính. */
export function isInstalledApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as { standalone?: boolean }).standalone)
  );
}

export function isPushDenied(): boolean {
  return Notification.permission === "denied";
}

export function isPushSupported() {
  return (
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function decodeServerKey(key: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (key.length % 4)) % 4);
  const base64 = (key + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

function hasSameKey(subscription: PushSubscription, expected: Uint8Array) {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === expected.length && bytes.every((byte, index) => byte === expected[index]);
}

/**
 * Xin quyền, đăng ký thiết bị và gửi thông báo thử. Phải gọi ngay trong lúc người dùng bấm nút.
 * Ném Error có lời nhắn tiếng Việt để hiện thẳng cho người dùng.
 */
export async function enablePushOnDevice(): Promise<void> {
  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
  if (permission === "denied") {
    throw new Error(
      "Bạn vừa chọn Chặn thông báo. Để nhận tin duyệt đơn, hãy mở Cài đặt trình duyệt/điện thoại và cấp lại quyền Thông báo.",
    );
  }
  if (permission !== "granted") {
    throw new Error("Bạn chưa cho phép gửi thông báo.");
  }

  const keyResponse = await fetch("/api/notifications/vapid-public-key");
  const keyData = await keyResponse.json();
  if (!keyResponse.ok || !keyData.publicKey) {
    throw new Error(keyData.error || "Không lấy được cấu hình thông báo đẩy.");
  }

  await navigator.serviceWorker.register("/service-worker.js");
  const registration = await navigator.serviceWorker.ready;
  const serverKey = decodeServerKey(keyData.publicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !hasSameKey(subscription, serverKey)) {
    await fetch("/api/notifications/subscription", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: serverKey.buffer,
  });

  const saveResponse = await fetch("/api/notifications/subscription", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription),
  });
  if (!saveResponse.ok) {
    const saveData = await saveResponse.json().catch(() => ({}));
    throw new Error(saveData.error || "Không lưu được thiết bị nhận thông báo.");
  }

  const testResponse = await fetch("/api/notifications/test", { method: "POST" });
  const testData = await testResponse.json();
  if (!testResponse.ok) {
    throw new Error(testData.error || "Đã lưu thiết bị nhưng chưa gửi được push thử.");
  }
  window.dispatchEvent(new Event(PUSH_ENABLED_EVENT));
}
