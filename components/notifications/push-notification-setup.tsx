"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BellOff, BellPlus, BellRing, Loader2 } from "lucide-react";
import {
  enablePushOnDevice,
  iosCanReceivePush,
  isInstalledApp,
  isIosDevice,
  isPushDenied,
  isPushSupported,
  PUSH_ENABLED_EVENT,
} from "@/components/notifications/push-client";

export default function PushNotificationSetup({
  alwaysShowLabel = false,
}: {
  alwaysShowLabel?: boolean;
}) {
  const router = useRouter();
  const [supported, setSupported] = useState(false);
  const [isIosSafariBrowser, setIsIosSafariBrowser] = useState(false);
  const [isOldIos, setIsOldIos] = useState(false);
  const [denied, setDenied] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [soundReady, setSoundReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const audioContext = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (!message) return;
    const timeoutId = window.setTimeout(() => setMessage(""), 8000);
    return () => window.clearTimeout(timeoutId);
  }, [message]);

  useEffect(() => {
    if (isIosDevice() && !iosCanReceivePush(window.navigator.userAgent)) {
      setIsOldIos(true);
    } else if (isIosDevice() && !isInstalledApp()) {
      setIsIosSafariBrowser(true);
    }

    const isSupported = isPushSupported();
    setSupported(isSupported);
    if (!isSupported) return;

    // 1. Phát hiện ngay nếu người dùng đã lỡ tắt / chặn thông báo
    if (Notification.permission === "denied") {
      setDenied(true);
      setEnabled(false);
    } else if (Notification.permission === "granted") {
      setDenied(false);
      navigator.serviceWorker
        .register("/service-worker.js")
        .then((registration) => registration.pushManager.getSubscription())
        .then((subscription) => {
          setEnabled(Boolean(subscription));
          // Đăng xuất chỉ gỡ đăng ký khỏi tài khoản cũ trên server: gắn lại
          // đăng ký sẵn có của trình duyệt cho tài khoản đang đăng nhập.
          if (subscription) {
            return fetch("/api/notifications/subscription", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(subscription.toJSON()),
            });
          }
        })
        .catch(() => undefined);
    }

    // 2. Lắng nghe trực tiếp khi người dùng đổi quyền trong Cài đặt trình duyệt
    if ("permissions" in navigator && navigator.permissions.query) {
      navigator.permissions
        .query({ name: "notifications" as PermissionName })
        .then((status) => {
          status.onchange = () => {
            const isBlocked = status.state === "denied";
            setDenied(isBlocked);
            if (isBlocked) setEnabled(false);
          };
        })
        .catch(() => undefined);
    }

    const playTing = () => {
      const context = audioContext.current;
      if (!context || context.state !== "running") return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(1046, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(
        1318,
        context.currentTime + 0.12,
      );
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        context.currentTime + 0.38,
      );
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.4);
    };

    const handlePushMessage = () => {
      playTing();
      router.refresh();
    };

    // Vừa bật ở chỗ khác trên trang (lời nhắc, nút còn lại).
    const handleEnabled = () => {
      setDenied(false);
      setEnabled(true);
    };

    navigator.serviceWorker.addEventListener("message", handlePushMessage);
    window.addEventListener(PUSH_ENABLED_EVENT, handleEnabled);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handlePushMessage);
      window.removeEventListener(PUSH_ENABLED_EVENT, handleEnabled);
    };
  }, [router]);

  async function enableNotifications() {
    if (!supported) return;

    // Nếu đang bị chặn, hiển thị hướng dẫn mở lại ngay khi bấm nút
    if (Notification.permission === "denied") {
      setDenied(true);
      setMessage(
        isIosDevice()
          ? "Bạn đã tắt thông báo. Hãy vào Cài đặt iPhone → tìm ứng dụng này → Thông báo → bật Cho phép thông báo, sau đó bấm lại nút này."
          : "Bạn đã chặn thông báo. Hãy bấm vào biểu tượng Ổ khóa / Cài đặt bên trái thanh địa chỉ web → Quyền → chuyển Thông báo sang Cho phép, rồi tải lại trang.",
      );
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          if (!audioContext.current) audioContext.current = new AudioCtx();
          // Không chờ: tiếng chuông hỏng cũng không được chặn việc xin quyền thông báo.
          void audioContext.current
            .resume()
            .then(() => setSoundReady(true))
            .catch(() => undefined);
        }
      } catch {
        // Bỏ qua lỗi audio trên iOS
      }

      await enablePushOnDevice();

      setDenied(false);
      setEnabled(true);
      setMessage("Đã bật thông báo đẩy thành công trên thiết bị này.");
    } catch (error) {
      setDenied(isPushDenied());
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể bật thông báo trên thiết bị này.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!supported) {
    return (
      <p className="text-xs text-amber-700" role="status">
        {isOldIos
          ? "iPhone này chưa hỗ trợ thông báo đẩy (cần iOS 16.4 trở lên). Hãy mở ứng dụng và xem chuông ở góc trên."
          : isIosSafariBrowser
          ? 'Trên iPhone/iPad: Bấm nút Chia sẻ (↑) ở thanh dưới → chọn "Thêm vào MH chính", sau đó mở ứng dụng từ màn hình chính để bật thông báo.'
          : "Cần truy cập qua HTTPS (hoặc localhost) để bật thông báo đẩy."}
      </p>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={enableNotifications}
        disabled={busy || (enabled && soundReady && !denied)}
        title={
          denied
            ? "Thông báo đang bị chặn trên trình duyệt. Bấm để xem cách bật lại."
            : enabled && soundReady
              ? "Thông báo và tiếng chuông đã bật trên thiết bị này"
              : enabled
                ? "Thông báo đẩy đã bật. Bấm để bật tiếng chuông cho phiên này."
                : "Bật thông báo đẩy và tiếng chuông"
        }
        className={`inline-flex h-11 mouse:h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors ${
          denied
            ? "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
            : enabled
              ? "border-emerald-200 bg-emerald-50 text-brand"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
        } disabled:cursor-default`}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : denied ? (
          <BellOff className="h-4 w-4" />
        ) : enabled && soundReady ? (
          <BellRing className="h-4 w-4" />
        ) : (
          // BellPlus (không phải Bell) để khác chuông danh sách thông báo bên cạnh.
          <BellPlus className="h-4 w-4" />
        )}
        <span className={alwaysShowLabel ? "inline" : "hidden 2xl:inline"}>
          {denied
            ? "Thông báo bị chặn"
            : enabled && soundReady
              ? "Đã bật thông báo"
              : enabled
                ? "Bật tiếng chuông"
                : "Bật thông báo"}
        </span>
      </button>
      {message && (
        <p
          role="status"
          className={`${alwaysShowLabel ? "mt-2 w-full" : "absolute right-0 top-full z-50 mt-2 w-72 shadow-lg"} rounded-lg border p-3 text-xs ${
            denied
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
