"use client";

import { logoutAction } from "@/lib/auth/actions";
import { useFormStatus } from "react-dom";
import { Loader2, LogOut } from "lucide-react";
import { clearAllChatHistory } from "@/components/assistant/chat-storage";

/**
 * Gỡ đăng ký push của thiết bị này khỏi tài khoản đang đăng xuất (máy dùng chung
 * không còn nhận thông báo của người vừa rời). Giữ nguyên đăng ký trong trình
 * duyệt: lần đăng nhập sau, PushNotificationSetup tự gắn lại cho tài khoản mới.
 * Tối đa 1,5 giây để không làm chậm việc đăng xuất.
 */
async function detachDevicePush(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const work = (async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await fetch("/api/notifications/subscription", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
  })().catch(() => undefined);
  await Promise.race([
    work,
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
}

export default function LogoutButton() {
  return (
    <form
      action={async () => {
        await detachDevicePush();
        // Xoá lịch sử chat AI (có thể chứa số liệu đồng nghiệp) trước khi rời phiên.
        clearAllChatHistory();
        await logoutAction();
      }}
    >
      <LogoutSubmit />
    </form>
  );
}

function LogoutSubmit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="flex min-h-11 items-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs font-medium sm:min-h-10 text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-red-600 transition-colors disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />
      ) : (
        <LogOut className="w-3.5 h-3.5" />
      )}
      {pending ? "Đang đăng xuất..." : "Đăng xuất"}
    </button>
  );
}
