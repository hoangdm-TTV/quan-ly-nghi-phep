"use client";

import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import Button from "@/components/ui/button";
import {
  enablePushOnDevice,
  isInstalledApp,
  isIosDevice,
  isPushSupported,
} from "@/components/notifications/push-client";

const SNOOZE_KEY = "push-reminder-snoozed-until";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

function isSnoozed() {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY)) > Date.now();
  } catch {
    return false;
  }
}

/** iPhone chỉ nhận thông báo đẩy từ iOS 16.4 và khi đã thêm ứng dụng vào màn hình chính. */
function canInstallForPush() {
  const version = /OS (\d+)_(\d+)/.exec(window.navigator.userAgent);
  if (!version) return false;
  const [major, minor] = [Number(version[1]), Number(version[2])];
  return major > 16 || (major === 16 && minor >= 4);
}

async function findReminder(): Promise<"enable" | "install" | null> {
  if (isSnoozed()) return null;
  if (isIosDevice() && !isInstalledApp()) return canInstallForPush() ? "install" : null;
  if (!isPushSupported() || Notification.permission === "denied") return null;
  if (Notification.permission === "default") return "enable";
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? null : "enable";
}

/** Nhắc bật thông báo đúng lúc cần (vừa có đơn, có đơn chờ duyệt). Để sau thì 14 ngày mới nhắc lại. */
export default function PushReminder({ reason }: { reason: string }) {
  const [reminder, setReminder] = useState<"enable" | "install" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    findReminder()
      .then((next) => {
        if (!cancelled) setReminder(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!reminder) return null;

  function snooze() {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    } catch {
      // Không lưu được thì chỉ ẩn trong lần mở này.
    }
    setReminder(null);
  }

  async function enable() {
    setBusy(true);
    setError("");
    try {
      await enablePushOnDevice();
      setDone(true);
    } catch (reasonOfFailure) {
      setError(
        reasonOfFailure instanceof Error
          ? reasonOfFailure.message
          : "Không thể bật thông báo trên thiết bị này.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Bật thông báo"
      className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4"
    >
      <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" aria-hidden />
      <div className="min-w-0 flex-1 text-sm text-sky-950">
        {done ? (
          <p role="status" className="font-semibold">
            Đã bật thông báo trên thiết bị này.
          </p>
        ) : (
          <>
            <p className="font-bold">{reason}</p>
            {reminder === "install" ? (
              <p className="mt-1">
                Trên iPhone: bấm nút Chia sẻ của Safari, chọn &quot;Thêm vào MH chính&quot;, mở ứng dụng
                từ màn hình chính rồi bấm Bật thông báo.
              </p>
            ) : (
              <Button size="sm" loading={busy} loadingLabel="Đang bật..." onClick={enable} className="mt-2">
                Bật thông báo
              </Button>
            )}
            {error && (
              <p role="alert" className="mt-2 text-rose-700">
                {error}
              </p>
            )}
          </>
        )}
      </div>
      <button
        type="button"
        onClick={done ? () => setReminder(null) : snooze}
        aria-label={done ? "Đóng" : "Để sau"}
        className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sky-700 hover:bg-sky-100"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </section>
  );
}
