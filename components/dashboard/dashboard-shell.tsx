"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { SafeUser } from "@/lib/types/user";
import type { ApprovalCounts } from "@/lib/dashboard/approval-counts";
import { hasApprovalQueue } from "@/lib/auth/roles";
import AppSidebar from "./app-sidebar";
import AppHeader from "./app-header";
import MobileBottomNav from "./mobile-bottom-nav";
import { useUpdates } from "./use-updates";
import NotificationBell from "@/components/notifications/notification-bell";
import { useActivityPing } from "@/components/activity/use-activity-ping";
import AssistantWidget from "@/components/assistant/assistant-widget";
import { getAssistantSuggestions } from "@/lib/assistant/suggestions";

interface DashboardShellProps {
  user: SafeUser;
  approvalCounts: ApprovalCounts;
  /** Người phải chấm công theo giờ và đã tới ngày áp dụng. */
  hasHourlyCheck: boolean;
  children: React.ReactNode;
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
  const pathname = usePathname();
  useActivityPing(user.id, pathname);
  const { counts, feed, setFeed, askNow } = useUpdates(hasApprovalQueue(user), approvalCounts);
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
        <AppHeader
          user={user}
          onOpenSidebar={openSidebar}
          bell={<NotificationBell feed={feed} onFeedChange={setFeed} onRetry={askNow} />}
        />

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
