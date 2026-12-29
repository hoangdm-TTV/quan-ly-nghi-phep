"use client";

import { logoutAction } from "@/lib/auth/actions";
import { LogOut } from "lucide-react";
import { clearAllChatHistory } from "@/components/assistant/chat-storage";
import { clearAllRequestDrafts } from "@/components/requests/request-draft";
import PendingSubmitButton from "@/components/shared/pending-submit-button";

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
        clearAllRequestDrafts();
        await logoutAction(pushEndpoint);
      }}
    >
      <PendingSubmitButton
        variant="secondary"
        size="sm"
        icon={LogOut}
        pendingLabel="Đang đăng xuất..."
        className="whitespace-nowrap font-medium hover:text-red-600 mouse:min-h-10"
      >
        Đăng xuất
      </PendingSubmitButton>
    </form>
  );
}
