import {
  Activity, Banknote, BarChart3, BellRing, Bot, CalendarCheck, CalendarDays, Camera, CheckCheck, CheckCircle2, CheckSquare, Clock, FileSpreadsheet,
  FileText, FolderOpen, LayoutDashboard, LogOut, Settings, ShieldCheck, Table2, Upload, UsersRound, type LucideIcon,
} from "lucide-react";
import { canManageHr } from "@/lib/auth/admin-account";
import {
  canAccessTimesheets, canApproveOutOfficeRequests, canApproveWorkflowRequests, canConfirmOutOfficeDepartures,
  canConfirmOutOfficeReturns, canManageHolidays, canManageLeaveNoticeExceptions, canViewRequestScope, hasRole,
} from "@/lib/auth/roles";
import type { ApprovalCounts } from "@/lib/dashboard/approval-counts";
import type { SafeUser } from "@/lib/types/user";

export interface MenuLeaf {
  name: string;
  href: string;
  icon: LucideIcon;
  /** Chỉ tô sáng khi đúng trang này, không tính trang con. */
  exact?: boolean;
  /** Số đơn đang chờ. */
  badge?: number;
}
export interface MenuGroup {
  id: string;
  name: string;
  icon: LucideIcon;
  children: MenuLeaf[];
}
export type MenuItem = MenuLeaf | MenuGroup;
export interface MenuSection {
  /** Trống: các mục đầu menu, không cần tiêu đề. */
  title: string;
  items: MenuItem[];
}
type MenuUser = Pick<SafeUser, "role" | "roles">;

/** Menu còn dài hơn mức này khi mở hết thì chỉ mở nhóm đang dùng. */
const MAX_ROWS_FULLY_OPEN = 12;

export const isGroup = (item: MenuItem): item is MenuGroup => "children" in item;
const when = <T,>(condition: boolean, ...items: T[]): T[] => (condition ? items : []);

/** Danh mục menu trái theo vai trò, đã bỏ mục không có quyền và phần trống. */
export function buildMenu(user: MenuUser, counts: ApprovalCounts, hasHourlyCheck: boolean): MenuSection[] {
  const tracksScope = canViewRequestScope(user);
  const scopeName = hasRole(user, "MANAGER") ? "Đơn phòng ban" : hasRole(user, "TEAM_LEAD") ? "Đơn trong team" : "Toàn bộ đơn công ty";
  const isAdmin = canManageHr(user);
  // Khớp canViewAdvancedReport (lib/dashboard/queries.ts, file server không import được ở client).
  const canViewReports = (["ADMIN", "TEAM_LEAD", "MANAGER", "DIRECTOR", "ACCOUNTANT"] as const).some((role) => hasRole(user, role));

  /** Chỉ có đơn của mình thì một mục là đủ, không cần nhóm. */
  const requests = (id: string, name: string, icon: LucideIcon, extra: MenuLeaf[] = []): MenuItem =>
    tracksScope
      ? {
          id, name, icon,
          children: [
            { name: "Đơn của tôi", href: `/${id}?tab=mine`, icon: FileText },
            { name: scopeName, href: `/${id}?tab=scope`, icon: FolderOpen },
            ...extra,
          ],
        }
      : { name, href: `/${id}`, icon };

  const sections: MenuSection[] = [
    {
      title: "",
      items: [
        { name: "Tổng quan", href: "/", icon: LayoutDashboard, exact: true },
        ...when(hasHourlyCheck, { name: "Chấm công theo giờ", href: "/hourly-check", icon: Camera, exact: true }),
      ],
    },
    {
      title: "Cần xử lý",
      items: [
        ...when(canApproveWorkflowRequests(user), { name: "Duyệt đơn nghỉ phép", href: "/approvals/leave", icon: CheckSquare, exact: true, badge: counts.leave }),
        ...when(canApproveOutOfficeRequests(user), { name: "Duyệt đơn ra ngoài", href: "/approvals/out-office", icon: CheckCheck, exact: true, badge: counts.outOffice }),
        ...when(canConfirmOutOfficeDepartures(user), { name: "Xác nhận bắt đầu ra", href: "/approvals/out-office/departures", icon: LogOut, badge: counts.outOfficeDepartures }),
        ...when(canConfirmOutOfficeReturns(user), { name: "Xác nhận đã về", href: "/approvals/out-office/returns", icon: CheckCircle2, badge: counts.outOfficeReturns }),
      ],
    },
    {
      title: "Đơn từ",
      items: [
        requests("leave", "Nghỉ phép", CalendarDays,
          when(canManageLeaveNoticeExceptions(user), { name: "Ngoại lệ báo trước", href: "/approvals/leave/exceptions", icon: ShieldCheck })),
        requests("out-office", "Ra ngoài", Clock),
      ],
    },
    {
      title: "Công ty",
      items: [
        ...when(canViewReports, { name: "Báo cáo", href: "/reports", icon: BarChart3 }),
        { name: "Danh bạ nhân sự", href: "/employees", icon: UsersRound, exact: true },
        ...when<MenuItem>(canAccessTimesheets(user), {
          id: "timesheet", name: "Bảng công", icon: Table2,
          children: [
            { name: "Công của tôi", href: "/timesheet/mine", icon: FileText },
            { name: "Bảng công công ty", href: "/timesheet/company", icon: FolderOpen },
            { name: "Dữ liệu chấm công", href: "/timesheet/attendance", icon: Clock },
            { name: "Chấm theo giờ", href: "/timesheet/hourly", icon: Camera },
            { name: "Bảng lương", href: "/timesheet/payroll", icon: Banknote },
            { name: "Dữ liệu Google Sheet", href: "/timesheet/sheets", icon: FileSpreadsheet },
            { name: "Quản lý bảng công", href: "/timesheet/import", icon: Upload },
          ],
        }),
        ...when<MenuItem>(isAdmin, {
          id: "admin", name: "Quản trị", icon: Settings,
          children: [
            { name: "Quản trị nhân sự", href: "/admin/hr", icon: UsersRound },
            ...when(canManageHolidays(user), { name: "Quản lý ngày lễ", href: "/holidays", icon: CalendarCheck }),
            { name: "Nhắc đơn chờ", href: "/admin/reminders", icon: BellRing },
            { name: "Đánh giá hành vi", href: "/admin/behavior", icon: Activity },
            { name: "Số liệu sử dụng", href: "/admin/usage", icon: BarChart3 },
            { name: "Giám sát trợ lý AI", href: "/admin/ai-monitor", icon: Bot },
          ],
        }),
      ],
    },
  ];
  return sections.filter((section) => section.items.length > 0);
}

const leavesOf = (item: MenuItem) => (isGroup(item) ? item.children : [item]);
const pathOf = (href: string) => href.split("?")[0];
const isUnder = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

/** Mục đang đứng: khớp cả tham số trên link; nhiều mục cùng khớp thì lấy mục dài nhất. Trống nếu không có. */
export function findActiveHref(sections: MenuSection[], pathname: string, params: { get(name: string): string | null }): string {
  // Trang đơn từ không ghi tab thì hiện phần toàn bộ; tạo đơn mới là đơn của mình.
  const tab = params.get("tab") ?? (pathname.endsWith("/new") ? "mine" : /^\/(leave|out-office)$/.test(pathname) ? "scope" : null);
  return sections
    .flatMap((section) => section.items.flatMap(leavesOf))
    .filter(({ href, exact }) => {
      const path = pathOf(href);
      if (exact ? pathname !== path : !isUnder(pathname, path)) return false;
      const query = href.split("?")[1];
      return !query || new URLSearchParams(query).get("tab") === tab;
    })
    .reduce((best, { href }) => (href.length > best.length ? href : best), "");
}

/** Nhóm chứa trang đang xem, kể cả trang chi tiết không có mục riêng. */
export const findActiveGroup = (sections: MenuSection[], pathname: string): string =>
  sections
    .flatMap((section) => section.items)
    .filter(isGroup)
    .find((group) => group.children.some(({ href }) => isUnder(pathname, pathOf(href))))?.id ?? "";

/** Menu ngắn thì mở sẵn mọi nhóm, khỏi bấm thêm. */
export function opensAllGroups(sections: MenuSection[]): boolean {
  const rows = sections.flatMap((section) => section.items).reduce((sum, item) => sum + 1 + (isGroup(item) ? item.children.length : 0), 0);
  return rows <= MAX_ROWS_FULLY_OPEN;
}
