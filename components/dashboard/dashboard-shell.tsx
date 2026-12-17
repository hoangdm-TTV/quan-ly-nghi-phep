"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SafeUser } from "@/lib/types/user";
import AppSidebar from "./app-sidebar";
import AppHeader from "./app-header";
import MobileBottomNav from "./mobile-bottom-nav";
import AssistantWidget from "@/components/assistant/assistant-widget";
import { getAssistantSuggestions } from "@/lib/assistant/suggestions";

interface DashboardShellProps {
  user: SafeUser;
  approvalCounts: {
    leave: number;
    outOffice: number;
    outOfficeReturns: number;
    outOfficeDepartures: number;
  };
  children: React.ReactNode;
}

export default function DashboardShell({
  user,
  approvalCounts,
  children,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  // Đổi trang bằng logo, nút Back… cũng đóng menu trái trên mobile.
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);
  const lastRefreshAt = useRef(Date.now());

  useEffect(() => {
    const refreshIfStale = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshAt.current < 10_000) return;
      lastRefreshAt.current = Date.now();
      router.refresh();
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      lastRefreshAt.current = Date.now();
      router.refresh();
    }, 10_000);
    document.addEventListener("visibilitychange", refreshIfStale);
    window.addEventListener("focus", refreshIfStale);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfStale);
      window.removeEventListener("focus", refreshIfStale);
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-[#f6f7f5] flex antialiased">
      {/* Sidebar navigation */}
      <AppSidebar
        user={user}
        approvalCounts={approvalCounts}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main layout container (offset 256px on desktop for w-64) */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <AppHeader
          user={user}
          approvalCounts={approvalCounts}
          onOpenSidebar={() => setSidebarOpen(true)}
        />

        <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 pt-6 pb-36 sm:px-6 sm:pt-8 lg:px-8 lg:pb-12">
          {children}
        </main>
      </div>
      <MobileBottomNav user={user} approvalCounts={approvalCounts} />
      <AssistantWidget userId={user.id} suggestions={getAssistantSuggestions(user)} />
    </div>
  );
}
