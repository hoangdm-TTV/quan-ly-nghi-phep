"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ApprovalCounts } from "@/lib/dashboard/approval-counts";
import { createUpdatePoller, isFullRefreshDue, type UpdatePoller } from "@/lib/dashboard/update-poller";
import type { NotificationItem, Updates } from "@/lib/dashboard/updates";

export type NotificationFeed = {
  items: NotificationItem[];
  unread: number;
  /** idle: chưa có câu trả lời nào; ready: đã có dữ liệu; error: chưa có dữ liệu và lượt vừa rồi lỗi. */
  status: "idle" | "ready" | "error";
};

/** Không nghe `scroll`: trang tải lại cũng làm cuộn, không phải người dùng thao tác. */
const INTERACTIONS = ["pointerdown", "pointermove", "keydown", "wheel"] as const;

function sameCounts(a: ApprovalCounts, b: ApprovalCounts): boolean {
  return (
    a.leave === b.leave &&
    a.outOffice === b.outOffice &&
    a.outOfficeReturns === b.outOfficeReturns &&
    a.outOfficeDepartures === b.outOfficeDepartures
  );
}

/**
 * Giữ số đơn chờ và thông báo luôn mới bằng một lượt hỏi nền `/api/updates` (nhịp: lib/dashboard/update-poller.ts).
 * Chỉ tải lại cả trang khi có thay đổi, hoặc đã lâu chưa tải.
 */
export function useUpdates(hasQueue: boolean, serverCounts: ApprovalCounts) {
  const router = useRouter();
  const pathname = usePathname();
  // Badge hiển thị theo state này: cập nhật từ lượt hỏi nền và từ server khi layout tải lại.
  const [counts, setCounts] = useState(serverCounts);
  const [feed, setFeed] = useState<NotificationFeed>({ items: [], unread: 0, status: "idle" });
  const latestCounts = useRef(serverCounts);
  const refreshedAt = useRef(0);
  const poller = useRef<UpdatePoller | null>(null);

  useEffect(() => {
    // null: chưa có câu trả lời nào để so, nên lượt đầu không bị coi là "vừa có tin mới".
    let seenNotifications: string | null = null;
    let newestNotification: string | null = null;
    let seenRequests: string | null = null;

    const ask = async (signal: AbortSignal, interactedAt: number) => {
      const countsBefore = latestCounts.current;
      let updates: Updates;
      try {
        const response = await fetch(`/api/updates?seen=${encodeURIComponent(seenNotifications ?? "")}`, {
          cache: "no-store",
          signal,
        });
        // Phiên đã hết hoặc bị thu hồi: tải lại để server đưa về trang đăng nhập.
        if (response.status === 401 && !signal.aborted) router.refresh();
        if (!response.ok) throw new Error(String(response.status));
        updates = await response.json();
      } catch {
        // Mất mạng tạm thời: giữ dữ liệu cũ nếu có, lượt sau hỏi lại.
        if (!signal.aborted) setFeed((current) => (current.status === "ready" ? current : { ...current, status: "error" }));
        return;
      }
      if (signal.aborted) return;

      const { approvalCounts, requestsVersion, notifications } = updates;
      let stale = isFullRefreshDue(refreshedAt.current, interactedAt);
      // Server vừa gửi số mới trong lúc chờ (vd. vừa duyệt đơn): bỏ số đếm của lượt này.
      if (latestCounts.current === countsBefore && !sameCounts(approvalCounts, countsBefore)) {
        latestCounts.current = approvalCounts;
        setCounts(approvalCounts);
        stale = true;
      }
      if (seenRequests !== null && requestsVersion !== seenRequests) stale = true;
      seenRequests = requestsVersion;
      if (notifications) {
        const newest = notifications.items[0]?.created_at ?? "";
        if (newestNotification !== null && newest > newestNotification) stale = true;
        newestNotification = newest;
        seenNotifications = notifications.version;
        setFeed({ items: notifications.items, unread: notifications.unread, status: "ready" });
      }
      if (!stale) return;
      refreshedAt.current = Date.now();
      router.refresh();
    };

    const current = createUpdatePoller({
      hasQueue,
      isVisible: () => document.visibilityState === "visible",
      ask,
    });
    poller.current = current;
    current.askNow();

    // iPhone mở lại trang từ bộ nhớ đệm (bfcache) có thể chỉ phát `pageshow`.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) current.resume();
    };
    const passive = { capture: true, passive: true };
    document.addEventListener("visibilitychange", current.resume);
    window.addEventListener("focus", current.resume);
    window.addEventListener("pageshow", onPageShow);
    INTERACTIONS.forEach((name) => document.addEventListener(name, current.touch, passive));
    return () => {
      current.stop();
      document.removeEventListener("visibilitychange", current.resume);
      window.removeEventListener("focus", current.resume);
      window.removeEventListener("pageshow", onPageShow);
      INTERACTIONS.forEach((name) => document.removeEventListener(name, current.touch, passive));
    };
  }, [router, hasQueue]);

  // Hai effect này phải đứng sau effect hỏi nền: giờ tải trang không được sớm hơn mốc bắt đầu đếm "không thao tác",
  // nếu không lúc vừa mở trang bị tính là đã có thao tác từ sau lần tải.
  useEffect(() => {
    latestCounts.current = serverCounts;
    refreshedAt.current = Date.now();
    setCounts(serverCounts);
  }, [serverCounts]);

  // Chuyển trang cũng là một lần tải dữ liệu mới từ server.
  useEffect(() => {
    refreshedAt.current = Date.now();
  }, [pathname]);

  const askNow = useCallback(() => poller.current?.askNow(), []);
  return { counts, feed, setFeed, askNow };
}
