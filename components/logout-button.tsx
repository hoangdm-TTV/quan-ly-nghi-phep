"use client";

import { logoutAction } from "@/lib/auth/actions";
import { useFormStatus } from "react-dom";
import { Loader2, LogOut } from "lucide-react";
import { clearAllChatHistory } from "@/components/assistant/chat-storage";

/**
 * Endpoint push của thiết bị này, gửi kèm khi đăng xuất để server gỡ khỏi tài
 * khoản (máy dùng chung không còn nhận thông báo của người vừa rời). Giữ nguyên
 * đăng ký trong trình duyệt: lần đăng nhập sau, PushNotificationSetup tự gắn lại
 * cho tài khoản mới. Chờ tối đa 1,5 giây để trình duyệt lỗi không chặn đăng xuất.
 */
async function getDevicePushEndpoint(): Promise<string | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const lookup = (async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    return subscription?.endpoint ?? null;
  })().catch(() => null);
  return Promise.race([
    lookup,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
  ]);
}

export default function LogoutButton() {
  return (
    <form
      action={async () => {
        const pushEndpoint = await getDevicePushEndpoint();
        // Xoá lịch sử chat AI (có thể chứa số liệu đồng nghiệp) trước khi rời phiên.
        clearAllChatHistory();
        await logoutAction(pushEndpoint);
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
