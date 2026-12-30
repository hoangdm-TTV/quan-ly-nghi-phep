"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { APP_VERSION } from "@/lib/app-version";

const RELOADED_KEY = "reloaded-for-version";
const SUBMIT_GRACE_MS = 60_000;

/** Mỗi bản mới chỉ tự tải lại một lần, để proxy trả trang cũ cũng không thành vòng lặp. */
function markReloaded(version: string) {
  try {
    if (sessionStorage.getItem(RELOADED_KEY) === version) return false;
    sessionStorage.setItem(RELOADED_KEY, version);
    return true;
  } catch {
    // Không nhớ được thì không tự tải lại; bấm gửi gặp lỗi bản cũ vẫn có error-fallback.tsx lo.
    return false;
  }
}

function hasOpenDialog() {
  return Array.from(document.querySelectorAll('[role="dialog"]')).some((node) => node.getClientRects().length > 0);
}

/**
 * App ở màn hình chính được mở lại từ nền vẫn giữ trang cũ. Mỗi lần hiện lại thì hỏi máy chủ,
 * có bản mới thì tải lại, trừ khi người dùng đang làm dở.
 */
export default function VersionCheck() {
  const pathname = usePathname();
  const editing = useRef(false);
  const submittedAt = useRef(-Infinity);

  useEffect(() => {
    editing.current = false;
  }, [pathname]);

  useEffect(() => {
    if (!APP_VERSION) return;
    let checking = false;

    const markEditing = () => {
      editing.current = true;
    };
    // Chụp ảnh/chọn tệp làm app ẩn rồi hiện lại trước khi trang nhận được tệp: tính từ lúc bấm.
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "file") markEditing();
    };
    const onSubmit = () => {
      submittedAt.current = Date.now();
    };
    const isBusy = () =>
      editing.current || Date.now() - submittedAt.current < SUBMIT_GRACE_MS || hasOpenDialog();

    const check = async () => {
      if (document.visibilityState !== "visible" || checking || isBusy()) return;
      checking = true;
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok) return;
        const { version } = (await response.json()) as { version?: string };
        // Hỏi lại isBusy: có thể vừa bắt đầu nhập trong lúc chờ.
        if (!version || version === APP_VERSION || isBusy()) return;
        if (markReloaded(version)) window.location.reload();
      } catch {
        // Mất mạng: lần mở sau hỏi lại.
      } finally {
        checking = false;
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void check();
    };

    document.addEventListener("input", markEditing, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("input", markEditing, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  return null;
}
