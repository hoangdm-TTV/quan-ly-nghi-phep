"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SafeUser } from "@/lib/types/user";
import type { ApprovalCounts } from "@/lib/dashboard/approval-counts";
import AppSidebar from "./app-sidebar";
import AppHeader from "./app-header";
import MobileBottomNav from "./mobile-bottom-nav";
import { useActivityPing } from "@/components/activity/use-activity-ping";
import AssistantWidget from "@/components/assistant/assistant-widget";
import { getAssistantSuggestions } from "@/lib/assistant/suggestions";

/** Hỏi số đếm badge (rẻ: chỉ vài COUNT) theo chu kỳ này. */
const COUNTS_POLL_MS = 15_000;
/**
 * Bình thường chỉ refresh toàn trang (chạy lại mọi query server) khi số đếm đổi. Chu kỳ
 * dài này để người không có badge (vd. Nhân viên) vẫn thấy trạng thái đơn mới khi mở tab lâu.
 */
const FULL_REFRESH_MS = 5 * 60_000;

interface DashboardShellProps {
  user: SafeUser;
  approvalCounts: ApprovalCounts;
  /** Người phải chấm công theo giờ và đã tới ngày áp dụng. */
  hasHourlyCheck: boolean;
  children: React.ReactNode;
}

function sameCounts(a: ApprovalCounts, b: ApprovalCounts): boolean {
  return (
    a.leave === b.leave &&
    a.outOffice === b.outOffice &&
    a.outOfficeReturns === b.outOfficeReturns &&
    a.outOfficeDepartures === b.outOfficeDepartures
  );
}

export default function DashboardShell({
  user,
  approvalCounts,
  hasHourlyCheck,
  children,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const openAssistant = useCallback(() => setAssistantOpen(true), []);
  const closeAssistant = useCallback(() => setAssistantOpen(false), []);
  const router = useRouter();
  const pathname = usePathname();
  useActivityPing(user.id, pathname);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const openSidebar = useCallback(() => setSidebarOpen(true), []);
  const assistantSuggestions = useMemo(
    () => getAssistantSuggestions(user),
    [user],
  );

  // Đổi trang bằng logo, nút Back… cũng đóng menu trái trên mobile.
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  // Badge hiển thị theo state này: cập nhật từ API định kỳ và từ server khi layout tải lại.
  const [counts, setCounts] = useState(approvalCounts);
  const lastRefreshAt = useRef(Date.now());
  const latestCounts = useRef(approvalCounts);
  useEffect(() => {
    latestCounts.current = approvalCounts;
    lastRefreshAt.current = Date.now();
    setCounts(approvalCounts);
  }, [approvalCounts]);

  // Chuyển trang cũng là một lần tải dữ liệu mới từ server.
  useEffect(() => {
    lastRefreshAt.current = Date.now();
  }, [pathname]);

  useEffect(() => {
    let checking = false;

    const refresh = () => {
      lastRefreshAt.current = Date.now();
      router.refresh();
    };

    const tick = async () => {
      if (document.visibilityState !== "visible" || checking) return;
      if (Date.now() - lastRefreshAt.current >= FULL_REFRESH_MS) {
        refresh();
        return;
      }
      checking = true;
      const countsBefore = latestCounts.current;
      try {
        const response = await fetch("/api/approval-counts", {
          cache: "no-store",
        });
        if (!response.ok) return;
        const nextCounts = (await response.json()) as ApprovalCounts;
        // Server vừa gửi số mới trong lúc chờ (vd. vừa duyệt đơn): bỏ kết quả cũ.
        if (latestCounts.current !== countsBefore) return;
        if (sameCounts(nextCounts, countsBefore)) return;
        latestCounts.current = nextCounts;
        setCounts(nextCounts);
        refresh();
      } catch {
        // Mất mạng tạm thời: bỏ qua, lần sau thử lại.
      } finally {
        checking = false;
      }
    };

    const interval = window.setInterval(tick, COUNTS_POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-[#f6f7f5] flex antialiased">
      {/* Dùng bàn phím: phím Tab đầu tiên bỏ qua cả menu trái. */}
      <a
        href="#noi-dung"
        className="fixed left-3 top-3 z-[60] -translate-y-20 rounded-lg bg-brand px-4 py-2.5 text-sm font-bold text-white shadow-lg focus:translate-y-0"
      >
        Tới nội dung chính
      </a>
      {/* Sidebar navigation */}
      <AppSidebar
        user={user}
        approvalCounts={counts}
        hasHourlyCheck={hasHourlyCheck}
        isOpen={sidebarOpen}
        onClose={closeSidebar}
      />

      {/* Main layout container (chừa chỗ cho menu trái w-72) */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-72">
        <AppHeader user={user} onOpenSidebar={openSidebar} />

        <main id="noi-dung" tabIndex={-1} className="flex-1 outline-none max-w-[1600px] w-full mx-auto px-4 pt-6 pb-[calc(9rem+var(--safe-bottom))] sm:px-6 sm:pt-8 lg:px-8 lg:pb-28">
          {children}
        </main>
      </div>
      <MobileBottomNav user={user} approvalCounts={counts} />
      <AssistantWidget
        userId={user.id}
        suggestions={assistantSuggestions}
        open={assistantOpen}
        onOpen={openAssistant}
        onClose={closeAssistant}
      />
    </div>
  );
}
