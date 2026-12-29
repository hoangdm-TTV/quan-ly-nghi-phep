"use client";
import { canManageLeaveNoticeExceptions } from "@/lib/auth/roles";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SafeUser } from "@/lib/types/user";
import {
  canAccessRequestModules,
  canApproveWorkflowRequests,
  canApproveOutOfficeRequests,
  canConfirmOutOfficeReturns,
  canConfirmOutOfficeDepartures,
  canSubmitPersonalRequests,
  canViewRequestScope,
  canManageHolidays,
  canAccessTimesheets,
} from "@/lib/auth/roles";
import { canManageHr } from "@/lib/auth/admin-account";
import { hasRole } from "@/lib/auth/roles";
import {
  LayoutDashboard,
  BarChart3,
  CalendarDays,
  Clock,
  CheckSquare,
  CheckCheck,
  CheckCircle2,
  UserCheck,
  Upload,
  FileSpreadsheet,
  FileText,
  ChevronDown,
  MessageCircle,
  CalendarCheck,
  Table2,
  FolderOpen,
  UsersRound,
  ShieldCheck,
  Bot,
  X,
} from "lucide-react";
import MenuLink, { useMenuNavigation } from "@/components/shared/menu-link";
import BrandLogo from "@/components/brand/brand-logo";
import UserAvatar from "@/components/profile/user-avatar";
import { useEscapeKey } from "@/components/shared/use-dismiss";

interface AppSidebarProps {
  user: SafeUser;
  approvalCounts: {
    leave: number;
    outOffice: number;
    outOfficeReturns: number;
    outOfficeDepartures: number;
  };
  isOpen: boolean;
  onClose: () => void;
  assistantOpen: boolean;
  onToggleAssistant: () => void;
}

interface NavLeaf {
  kind: "leaf";
  name: string;
  href: string;
  icon: typeof LayoutDashboard;
  show: boolean;
  exact?: boolean;
}

interface NavChild {
  name: string;
  href: string;
  icon: typeof LayoutDashboard;
  show: boolean;
  badge?: number;
}

interface NavGroup {
  kind: "group";
  id: string;
  name: string;
  icon: typeof LayoutDashboard;
  show: boolean;
  children: NavChild[];
}

type NavItem = NavLeaf | NavGroup;

function isPathActive(
  pathname: string,
  href: string,
  exact = false,
  currentParams?: URLSearchParams,
) {
  const [routePath, query] = href.split("?");
  const routeMatches = exact
    ? pathname === routePath
    : pathname === routePath || pathname.startsWith(`${routePath}/`);
  if (!routeMatches) return false;
  if (!query) return true;
  return Array.from(new URLSearchParams(query).entries()).every(
    ([key, value]) => currentParams?.get(key) === value,
  );
}

function SidebarIdentity({ user }: { user: SafeUser }) {
  return (
    <>
      <UserAvatar
        userId={user.id}
        name={user.full_name}
        className="h-9 w-9 shrink-0 rounded-full border border-emerald-200 bg-emerald-100 text-xs text-brand"
      />
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-sm font-semibold text-slate-900"
          title={user.full_name}
        >
          {user.full_name}
        </p>
        <p className="truncate text-[11px] text-slate-500">
          {user.position || "Chưa cập nhật chức vụ"}
          {user.department_name ? ` • ${user.department_name}` : ""}
        </p>
      </div>
    </>
  );
}

/** Khớp breakpoint `lg`: từ đây sidebar luôn hiện, dưới đó là menu trượt. */
const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}

export default function AppSidebar({
  user,
  approvalCounts,
  isOpen,
  onClose,
  assistantOpen,
  onToggleAssistant,
}: AppSidebarProps) {
  const currentPathname = usePathname();
  const currentParams = useSearchParams();
  // Bấm mục nào là tô sáng mục đó ngay, không chờ trang mở xong.
  const { target, navigate } = useMenuNavigation();
  const [targetPath, targetQuery] = target?.split("?") ?? [];
  const pathname = targetPath ?? currentPathname;
  const searchParams = useMemo(
    () => (targetPath === undefined ? currentParams : new URLSearchParams(targetQuery)),
    [targetPath, targetQuery, currentParams],
  );
  const canSubmit = canSubmitPersonalRequests(user);
  const canApprove = canApproveWorkflowRequests(user);
  const canApproveOutOffice = canApproveOutOfficeRequests(user);
  const canConfirmOutOffice = canConfirmOutOfficeReturns(user);
  const canConfirmDeparture = canConfirmOutOfficeDepartures(user);
  // Kế toán thuần không có trang hồ sơ (giống chip hồ sơ trên header).
  const canViewProfile = user.role !== "ACCOUNTANT" || user.roles.length > 1;
  const canTrackScope = canViewRequestScope(user);
  const canUseRequests = canAccessRequestModules(user);
  const canManageHolidaysForRole = canManageHolidays(user);
  // Khớp canViewAdvancedReport (lib/dashboard/queries.ts, file server không import được ở client).
  const canViewReports = (
    ["ADMIN", "TEAM_LEAD", "MANAGER", "DIRECTOR", "ACCOUNTANT"] as const
  ).some((role) => hasRole(user, role));

  const navigation: NavItem[] = [
    {
      kind: "leaf",
      name: "Tổng quan",
      href: "/",
      icon: LayoutDashboard,
      show: true,
      exact: true,
    },
    {
      kind: "leaf",
      name: "Báo cáo",
      href: "/reports",
      icon: BarChart3,
      show: canViewReports,
      exact: false,
    },
    {
      kind: "group",
      id: "leave",
      name: "Nghỉ phép",
      icon: CalendarDays,
      show: canUseRequests,
      children: [
        {
          name: "Đơn của tôi",
          href: canTrackScope ? "/leave?tab=mine" : "/leave",
          icon: FileText,
          show: canSubmit,
        },
        {
          name:
            hasRole(user, "MANAGER")
              ? "Đơn phòng ban"
              : hasRole(user, "TEAM_LEAD")
                ? "Đơn trong team"
                : "Toàn bộ đơn công ty",
          href: "/leave?tab=scope",
          icon: FolderOpen,
          show: canTrackScope,
        },
        {
          name: "Duyệt đơn nghỉ phép",
          href: "/approvals/leave",
          icon: CheckSquare,
          show: canApprove,
          badge: approvalCounts.leave,
        },
        {
          name: "Ngoại lệ báo trước",
          href: "/approvals/leave/exceptions",
          icon: ShieldCheck,
          show: canManageLeaveNoticeExceptions(user),
        },
      ],
    },
    {
      kind: "group",
      id: "out-office",
      name: "Ra ngoài",
      icon: Clock,
      show: canUseRequests,
      children: [
        {
          name: "Đơn của tôi",
          href: canTrackScope ? "/out-office?tab=mine" : "/out-office",
          icon: FileText,
          show: canSubmit,
        },
        {
          name:
            hasRole(user, "MANAGER")
              ? "Đơn phòng ban"
              : hasRole(user, "TEAM_LEAD")
                ? "Đơn trong team"
                : "Toàn bộ đơn công ty",
          href: "/out-office?tab=scope",
          icon: FolderOpen,
          show: canTrackScope,
        },
        {
          name: "Duyệt đơn ra ngoài",
          href: "/approvals/out-office",
          icon: CheckCheck,
          show: canApproveOutOffice,
          badge: approvalCounts.outOffice,
        },
        {
          name: "Xác nhận bắt đầu ra",
          href: "/approvals/out-office/departures",
          icon: CheckCircle2,
          show: canConfirmDeparture,
          badge: approvalCounts.outOfficeDepartures,
        },
        {
          name: "Xác nhận đã về",
          href: "/approvals/out-office/returns",
          icon: CheckCircle2,
          show: canConfirmOutOffice,
          badge: approvalCounts.outOfficeReturns,
        },
      ],
    },
    {
      kind: "group",
      id: "timesheet",
      name: "Bảng công",
      icon: Table2,
      show: canAccessTimesheets(user),
      children: [
        { name: "Công của tôi", href: "/timesheet/mine", icon: FileText, show: true },
        { name: "Bảng công công ty", href: "/timesheet/company", icon: FolderOpen, show: true },
        { name: "Dữ liệu chấm công", href: "/timesheet/attendance", icon: Clock, show: true },
        { name: "Dữ liệu Google Sheet", href: "/timesheet/sheets", icon: FileSpreadsheet, show: true },
        { name: "Quản lý bảng công", href: "/timesheet/import", icon: Upload, show: true },
      ],
    },
    {
      kind: "leaf",
      name: "Quản lý ngày lễ",
      href: "/holidays",
      icon: CalendarCheck,
      show: canManageHolidaysForRole,
      exact: true,
    },
    {
      kind: "leaf",
      name: "Danh bạ nhân sự",
      href: "/employees",
      icon: UsersRound,
      show: true,
      exact: true,
    },
    {
      kind: "leaf",
      name: "Quản trị nhân sự",
      href: "/admin/hr",
      icon: UsersRound,
      show: canManageHr(user),
      exact: false,
    },
    {
      kind: "leaf",
      name: "Giám sát trợ lý AI",
      href: "/admin/ai-monitor",
      icon: Bot,
      show: canManageHr(user),
      exact: false,
    },
    {
      kind: "leaf",
      name: "Số liệu sử dụng",
      href: "/admin/usage",
      icon: BarChart3,
      show: canManageHr(user),
      exact: false,
    },
    {
      kind: "leaf",
      name: "Hồ sơ tài khoản",
      href: "/profile",
      icon: UserCheck,
      show: user.role !== "ACCOUNTANT" || user.roles.length > 1,
      exact: true,
    },
  ];

  const visibleItems = navigation
    .map((item) => {
      if (item.kind === "leaf") return item;
      return { ...item, children: item.children.filter((child) => child.show) };
    })
    .filter(
      (item) => item.show && (item.kind === "leaf" || item.children.length > 0),
    );

  // Nhiều mục cùng khớp (vd. /approvals/leave và /approvals/leave/exceptions): chỉ tô sáng mục khớp dài nhất.
  const activeHref = visibleItems
    .flatMap((item) =>
      item.kind === "leaf"
        ? [{ href: item.href, exact: item.exact }]
        : item.children.map((child) => ({ href: child.href, exact: false })),
    )
    .filter(({ href, exact }) => isPathActive(pathname, href, exact, searchParams))
    .reduce((best, { href }) => (href.length > best.length ? href : best), "");

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const item of visibleItems) {
      if (item.kind === "group") {
        initial[item.id] = true;
      }
    }
    return initial;
  });

  // Gộp thành chuỗi để effect không chạy lại mỗi lần render (navigation tạo mới liên tục).
  const activeGroupIds = visibleItems
    .filter(
      (item) =>
        item.kind === "group" &&
        item.children.some((child) => child.href === activeHref),
    )
    .map((item) => (item.kind === "group" ? item.id : ""))
    .join(",");

  // Theo dõi cả pathname/searchParams: mỗi lần chuyển trang đều mở lại nhóm đang đứng.
  useEffect(() => {
    if (!activeGroupIds) return;
    setOpenGroups((prev) => {
      const next = { ...prev };
      for (const id of activeGroupIds.split(",")) next[id] = true;
      return next;
    });
  }, [activeGroupIds, pathname, searchParams]);

  const isDesktop = useIsDesktop();
  const drawerOpen = isOpen && !isDesktop;
  const asideRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useEscapeKey(onClose, drawerOpen);

  // Mở menu trượt: đưa focus vào menu; đóng thì trả về nút đã mở.
  useEffect(() => {
    if (!drawerOpen) return;
    const aside = asideRef.current;
    const opener = document.activeElement;
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      const focusLeft = active && active !== document.body && !aside?.contains(active);
      if (!focusLeft && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [drawerOpen]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden transition-opacity"
        />
      )}

      {/* Đóng trên mobile: inert để Tab/trình đọc màn hình không vào menu đang ẩn; iOS < 15.5
          chưa hỗ trợ inert nên thêm invisible (chỉ ẩn sau khi trượt xong). */}
      <aside
        ref={asideRef}
        inert={!isOpen && !isDesktop}
        className={`fixed top-0 bottom-0 left-0 z-50 w-[calc(18rem+env(safe-area-inset-left,0px))] pl-[env(safe-area-inset-left,0px)] border-r border-slate-200/80 bg-[#fafbfa] text-slate-700 flex flex-col duration-200 ease-in-out lg:translate-x-0 ${
          isOpen
            ? "translate-x-0 transition-transform"
            : "-translate-x-full transition-[transform,visibility] max-lg:invisible"
        }`}
      >
        {/* Brand Header - Aligned h-16 with top AppHeader */}
        <div className="h-16 shrink-0 flex items-center justify-between px-4 border-b border-slate-200/80 bg-white">
          <BrandLogo
            size="sm"
            subtitle="Nghỉ phép & đơn ra ngoài"
            showBadge={true}
            href="/"
          />
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-2 py-4 space-y-1.5 overflow-y-auto [scrollbar-width:thin]">
          <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Hệ thống quản lý
          </p>

          {visibleItems.map((item) => {
            if (item.kind === "leaf") {
              const isActive = item.href === activeHref;
              const Icon = item.icon;
              return (
                <MenuLink
                  key={item.name}
                  href={item.href}
                  navigate={navigate}
                  onClick={onClose}
                  className={`flex min-h-11 mouse:min-h-0 items-center gap-3 px-3.5 py-2.5 mouse:py-2 rounded-xl text-sm font-semibold ${
                    isActive
                      ? "bg-brand text-white shadow-xs"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${isActive ? "text-white" : "text-slate-500"}`}
                  />
                  <span>{item.name}</span>
                </MenuLink>
              );
            }

            const visibleChildren = item.children;
            const groupActive = visibleChildren.some((child) => child.href === activeHref);
            const isOpenGroup = openGroups[item.id] ?? groupActive;
            const GroupIcon = item.icon;

            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(item.id)}
                  className={`w-full flex min-h-11 mouse:min-h-0 items-center gap-3 px-3.5 py-2.5 mouse:py-2 rounded-xl text-sm font-semibold ${
                    groupActive
                      ? "bg-emerald-50/70 text-brand"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                  aria-expanded={isOpenGroup}
                >
                  <GroupIcon
                    className={`w-5 h-5 shrink-0 ${groupActive ? "text-brand" : "text-slate-500"}`}
                  />
                  <span className="flex-1 text-left">{item.name}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                      isOpenGroup ? "rotate-0" : "-rotate-90"
                    }`}
                  />
                </button>

                {isOpenGroup && (
                  <div className="ml-4 pl-2 border-l-2 border-emerald-200/60 space-y-1 my-1">
                    {visibleChildren.map((child) => {
                      const isActive = child.href === activeHref;
                      const ChildIcon = child.icon;
                      return (
                        <MenuLink
                          key={child.href}
                          href={child.href}
                          navigate={navigate}
                          onClick={onClose}
                          className={`flex min-h-11 mouse:min-h-0 items-center gap-2 px-2 py-2 mouse:py-1.5 rounded-lg text-sm font-medium ${
                            isActive
                              ? "bg-emerald-100/70 text-brand font-bold border-l-3 border-brand"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          }`}
                        >
                          <ChildIcon
                            className={`w-4 h-4 shrink-0 ${isActive ? "text-brand" : "text-slate-400"}`}
                          />
                          <span className="flex-1">{child.name}</span>
                          {child.badge !== undefined && child.badge > 0 && (
                            <span
                              className="min-w-5 rounded-full bg-amber-500 px-1.5 py-0.5 text-center text-[10px] font-black leading-none text-white shadow-sm"
                              aria-label={`${child.badge} đơn cần xử lý`}
                            >
                              {child.badge > 99 ? "99+" : child.badge}
                            </span>
                          )}
                        </MenuLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Sidebar Footer: luôn cho biết đang đăng nhập tài khoản nào (kể cả Kế toán không có trang hồ sơ) */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50/70 p-3 pb-[calc(0.75rem+var(--safe-bottom))]">
          {/* Máy tính: trợ lý mở từ đây, không để nút nổi che cột thao tác của bảng. */}
          <button
            type="button"
            onClick={onToggleAssistant}
            aria-label={assistantOpen ? "Đóng trợ lý AI" : "Mở trợ lý AI"}
            aria-expanded={assistantOpen}
            className="mb-2 hidden min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-3 text-sm font-semibold text-white transition-colors hover:bg-brand-dark mouse:min-h-10 lg:flex"
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
            Trợ lý AI
          </button>
          {canViewProfile ? (
            <MenuLink
              href="/profile"
              navigate={navigate}
              onClick={onClose}
              title="Xem hồ sơ tài khoản"
              className="flex items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-white"
            >
              <SidebarIdentity user={user} />
            </MenuLink>
          ) : (
            <div className="flex items-center gap-2.5 p-1.5">
              <SidebarIdentity user={user} />
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
