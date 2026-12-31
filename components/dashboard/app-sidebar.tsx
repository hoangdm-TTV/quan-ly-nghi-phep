"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, X } from "lucide-react";
import type { ApprovalCounts } from "@/lib/dashboard/approval-counts";
import type { SafeUser } from "@/lib/types/user";
import MenuLink, { useMenuNavigation } from "@/components/shared/menu-link";
import BrandLogo from "@/components/brand/brand-logo";
import UserAvatar from "@/components/profile/user-avatar";
import { useEscapeKey } from "@/components/shared/use-dismiss";
import { buildMenu, findActiveGroup, findActiveHref, isGroup, opensAllGroups, type MenuLeaf } from "./menu-items";

interface AppSidebarProps {
  user: SafeUser;
  approvalCounts: ApprovalCounts;
  hasHourlyCheck: boolean;
  isOpen: boolean;
  onClose: () => void;
}

function SidebarIdentity({ user, linksToProfile }: { user: SafeUser; linksToProfile: boolean }) {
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
        {linksToProfile && <p className="text-xs font-semibold text-brand">Hồ sơ tài khoản</p>}
      </div>
    </>
  );
}

function MenuRow({ item, nested = false, active, navigate, onClose }: {
  item: MenuLeaf;
  nested?: boolean;
  active: boolean;
  navigate: (href: string) => void;
  onClose: () => void;
}) {
  const Icon = item.icon;
  const tone = nested
    ? active
      ? "bg-emerald-100/70 text-brand font-bold border-l-3 border-brand"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    : active
      ? "bg-brand text-white shadow-xs"
      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900";
  const iconTone = nested ? (active ? "text-brand" : "text-slate-400") : active ? "text-white" : "text-slate-500";
  return (
    <MenuLink
      href={item.href}
      navigate={navigate}
      onClick={onClose}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 mouse:min-h-0 items-center text-sm ${nested ? "gap-2 rounded-lg px-2 py-2 mouse:py-1.5 font-medium" : "gap-3 rounded-xl px-3.5 py-2.5 mouse:py-2 font-semibold"} ${tone}`}
    >
      <Icon className={`${nested ? "w-4 h-4" : "w-5 h-5"} shrink-0 ${iconTone}`} aria-hidden />
      <span className="flex-1">{item.name}</span>
      {item.badge ? (
        <span
          className="min-w-5 rounded-full bg-amber-500 px-1.5 py-0.5 text-center text-[10px] font-black leading-none text-white shadow-sm"
          aria-label={`${item.badge} đơn cần xử lý`}
        >
          {item.badge > 99 ? "99+" : item.badge}
        </span>
      ) : null}
    </MenuLink>
  );
}

/** Chừa lề (px) để mục vừa cuộn tới không dính mép. */
const REVEAL_MARGIN = 8;

/** Cuộn riêng phần menu vừa đủ để thấy `row`; không dùng scrollIntoView vì có thể cuộn cả trang. */
function revealIn(nav: HTMLElement | null, row: Element | null | undefined) {
  if (!nav || !row) return;
  const frame = nav.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  if (box.top < frame.top) nav.scrollTop -= frame.top - box.top + REVEAL_MARGIN;
  else if (box.bottom > frame.bottom) nav.scrollTop += Math.min(box.bottom - frame.bottom + REVEAL_MARGIN, box.top - frame.top);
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
  hasHourlyCheck,
  isOpen,
  onClose,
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
  // Kế toán thuần không có trang hồ sơ (giống chip hồ sơ trên header).
  const canViewProfile = user.role !== "ACCOUNTANT" || user.roles.length > 1;

  const sections = buildMenu(user, approvalCounts, hasHourlyCheck);
  const activeHref = findActiveHref(sections, pathname, searchParams);
  const activeGroup = findActiveGroup(sections, pathname);
  const openByDefault = opensAllGroups(sections);
  /** Nhóm người dùng đã tự bấm mở/đóng; nhóm khác theo mặc định. */
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  // Theo dõi cả pathname/searchParams: mỗi lần chuyển trang, nhóm đang đứng quay về mặc định (mở), rời đi thì tự đóng.
  useEffect(() => {
    setOpenGroups((prev) => {
      if (!(activeGroup in prev)) return prev;
      const next = { ...prev };
      delete next[activeGroup];
      return next;
    });
  }, [activeGroup, pathname, searchParams]);

  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    revealIn(navRef.current, navRef.current?.querySelector('[aria-current="page"]'));
  }, [activeHref]);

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
        <nav ref={navRef} aria-label="Menu chính" className="flex-1 px-2 py-3 overflow-y-auto [scrollbar-width:thin]">
          {sections.map((section) => (
            <div key={section.title} className="space-y-0.5">
              {section.title && (
                <p className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">{section.title}</p>
              )}
              {section.items.map((item) => {
                if (!isGroup(item)) {
                  return <MenuRow key={item.href} item={item} active={item.href === activeHref} navigate={navigate} onClose={onClose} />;
                }
                const groupActive = item.id === activeGroup;
                const isOpenGroup = openGroups[item.id] ?? (openByDefault || groupActive);
                const GroupIcon = item.icon;
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={(event) => {
                        const box = event.currentTarget.parentElement;
                        setOpenGroups((prev) => ({ ...prev, [item.id]: !isOpenGroup }));
                        // Chờ các mục con hiện ra rồi mới đo.
                        if (!isOpenGroup) requestAnimationFrame(() => revealIn(navRef.current, box));
                      }}
                      className={`w-full flex min-h-11 mouse:min-h-0 items-center gap-3 px-3.5 py-2.5 mouse:py-2 rounded-xl text-sm font-semibold ${
                        groupActive
                          ? "bg-emerald-50/70 text-brand"
                          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                      aria-expanded={isOpenGroup}
                    >
                      <GroupIcon className={`w-5 h-5 shrink-0 ${groupActive ? "text-brand" : "text-slate-500"}`} aria-hidden />
                      <span className="flex-1 text-left">{item.name}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpenGroup ? "rotate-0" : "-rotate-90"}`}
                        aria-hidden
                      />
                    </button>
                    {isOpenGroup && (
                      <div className="ml-4 my-1 space-y-0.5 border-l-2 border-emerald-200/60 pl-2">
                        {item.children.map((child) => (
                          <MenuRow key={child.href} item={child} nested active={child.href === activeHref} navigate={navigate} onClose={onClose} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: luôn cho biết đang đăng nhập tài khoản nào (kể cả Kế toán không có trang hồ sơ) */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50/70 p-3 pb-[calc(0.75rem+var(--safe-bottom))]">
          {canViewProfile ? (
            <MenuLink
              href="/profile"
              navigate={navigate}
              onClick={onClose}
              aria-current={pathname === "/profile" ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-white ${pathname === "/profile" ? "bg-white ring-1 ring-emerald-200" : ""}`}
            >
              <SidebarIdentity user={user} linksToProfile />
            </MenuLink>
          ) : (
            <div className="flex items-center gap-2.5 p-1.5">
              <SidebarIdentity user={user} linksToProfile={false} />
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
