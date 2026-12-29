"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  Clock,
  CheckSquare,
  Plus,
  UserCheck,
  X,
} from "lucide-react";
import MenuLink, { useMenuNavigation } from "@/components/shared/menu-link";
import type { SafeUser } from "@/lib/types/user";
import {
  canAccessRequestModules,
  canApproveWorkflowRequests,
  canApproveOutOfficeRequests,
  canConfirmOutOfficeDepartures,
  canConfirmOutOfficeReturns,
  canSubmitPersonalRequests,
} from "@/lib/auth/roles";

interface MobileBottomNavProps {
  user: SafeUser;
  approvalCounts: {
    leave: number;
    outOffice: number;
    outOfficeReturns: number;
    outOfficeDepartures: number;
  };
}

export default function MobileBottomNav({
  user,
  approvalCounts,
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const { target, navigate } = useMenuNavigation();
  const activePath = target ?? pathname;
  const [quickOpen, setQuickOpen] = useState(false);

  // Đổi trang (kể cả nút Back) thì đóng popup tạo đơn nhanh.
  useEffect(() => {
    setQuickOpen(false);
  }, [pathname]);

  const canUseRequests = canAccessRequestModules(user);
  const canSubmit = canSubmitPersonalRequests(user);
  const canApproveLeave = canApproveWorkflowRequests(user);
  const canApproveOut = canApproveOutOfficeRequests(user);
  const canConfirmDep = canConfirmOutOfficeDepartures(user);
  const canConfirmRet = canConfirmOutOfficeReturns(user);
  const hasAnyApproval =
    canApproveLeave || canApproveOut || canConfirmDep || canConfirmRet;

  // Bảo vệ, Kế toán chỉ xác nhận ra/về, không duyệt.
  const approvalLabel = canApproveLeave || canApproveOut ? "Duyệt đơn" : "Xác nhận";

  const totalApprovals =
    approvalCounts.leave +
    approvalCounts.outOffice +
    approvalCounts.outOfficeDepartures +
    approvalCounts.outOfficeReturns;

  // Mở hàng đợi đầu tiên còn đơn; không còn đơn nào thì mở hàng đợi đầu tiên được xem.
  const approvalQueues = [
    { allowed: canApproveLeave, count: approvalCounts.leave, href: "/approvals/leave" },
    { allowed: canApproveOut, count: approvalCounts.outOffice, href: "/approvals/out-office" },
    { allowed: canConfirmDep, count: approvalCounts.outOfficeDepartures, href: "/approvals/out-office/departures" },
    { allowed: canConfirmRet, count: approvalCounts.outOfficeReturns, href: "/approvals/out-office/returns" },
  ].filter((queue) => queue.allowed);
  const approvalHref =
    (approvalQueues.find((queue) => queue.count > 0) ?? approvalQueues[0])
      ?.href ?? "/approvals/out-office/returns";

  const isActive = (href: string, exact = false) =>
    exact
      ? activePath === href
      : activePath === href || activePath.startsWith(`${href}/`);

  return (
    <>
      {quickOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs lg:hidden"
          onClick={() => setQuickOpen(false)}
        />
      )}

      {quickOpen && canSubmit && (
        <div className="fixed bottom-[calc(5rem+var(--safe-bottom))] left-1/2 z-50 w-[min(20rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-xl lg:hidden">
          <p className="px-2.5 pb-2 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Tạo đơn nhanh
          </p>
          <div className="space-y-1.5">
            <MenuLink
              navigate={navigate}
              href="/leave/new"
              onClick={() => setQuickOpen(false)}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-emerald-50 hover:text-brand"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-brand">
                <CalendarDays className="h-4 w-4" />
              </span>
              <span>Đơn nghỉ phép</span>
            </MenuLink>
            <MenuLink
              navigate={navigate}
              href="/out-office/new"
              onClick={() => setQuickOpen(false)}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-700"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-700">
                <Clock className="h-4 w-4" />
              </span>
              <span>Ra ngoài / Đi muộn / Về sớm</span>
            </MenuLink>
          </div>
        </div>
      )}

      <nav
        aria-label="Điều hướng nhanh"
        // z-30: nằm dưới lớp phủ menu trái (z-40); popup tạo đơn mở thì nổi lên trên lớp phủ của popup.
        className={`fixed inset-x-0 bottom-0 ${quickOpen ? "z-40" : "z-30"} border-t border-slate-200/80 bg-white/95 pb-[var(--safe-bottom)] backdrop-blur-md lg:hidden`}
      >
        <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-2">
          <MenuLink
            navigate={navigate}
            href="/"
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold ${
              isActive("/", true)
                ? "text-brand"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span className="truncate">Tổng quan</span>
          </MenuLink>

          {canUseRequests && (
            <MenuLink
              navigate={navigate}
              href="/leave"
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold ${
                isActive("/leave")
                  ? "text-brand"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <CalendarDays className="h-5 w-5" />
              <span className="truncate">Nghỉ phép</span>
            </MenuLink>
          )}

          {canSubmit && (
            <div className="flex flex-1 justify-center">
              <button
                type="button"
                onClick={() => setQuickOpen((v) => !v)}
                aria-label={quickOpen ? "Đóng tạo đơn nhanh" : "Tạo đơn mới"}
                aria-expanded={quickOpen}
                className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand text-white shadow-md transition-transform active:scale-95"
              >
                {quickOpen ? (
                  <X className="h-5 w-5" />
                ) : (
                  <Plus className="h-5 w-5" />
                )}
              </button>
            </div>
          )}

          {canUseRequests && (
            <MenuLink
              navigate={navigate}
              href="/out-office"
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold ${
                isActive("/out-office")
                  ? "text-brand"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Clock className="h-5 w-5" />
              <span className="truncate">Ra ngoài</span>
            </MenuLink>
          )}

          {hasAnyApproval ? (
            <MenuLink
              navigate={navigate}
              href={approvalHref}
              className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold ${
                isActive("/approvals")
                  ? "text-brand"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <div className="relative">
                <CheckSquare className="h-5 w-5" />
                {totalApprovals > 0 && (
                  <span className="absolute -right-2 -top-1.5 min-w-4 rounded-full bg-amber-500 px-1 text-center text-[9px] font-bold leading-4 text-white">
                    {totalApprovals > 99 ? "99+" : totalApprovals}
                  </span>
                )}
              </div>
              <span className="truncate">{approvalLabel}</span>
            </MenuLink>
          ) : (
            <MenuLink
              navigate={navigate}
              href="/profile"
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold ${
                isActive("/profile")
                  ? "text-brand"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <UserCheck className="h-5 w-5" />
              <span className="truncate">Tài khoản</span>
            </MenuLink>
          )}
        </div>
      </nav>
    </>
  );
}
