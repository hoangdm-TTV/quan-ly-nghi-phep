import type { ReactNode } from "react";
import Link from "next/link";
import { Plus, type LucideIcon } from "lucide-react";
import PushReminder from "@/components/notifications/push-reminder";
import ExportForm from "@/components/requests/export-form";
import ScopeFilterForm from "@/components/requests/scope-filter-form";
import EmptyState from "@/components/shared/empty-state";
import MobileCollapse from "@/components/shared/mobile-collapse";
import PaginationControls from "@/components/shared/pagination-controls";
import { buttonClassName } from "@/components/ui/button";
import { hasRole } from "@/lib/auth/roles";
import type { getRequestListScopeOptions } from "@/lib/db/queries/users";
import type { pageOf } from "@/lib/pagination";
import type { RequestListView } from "@/lib/requests/list-view";
import type { SafeUser } from "@/lib/types/user";

type Props = {
  user: SafeUser;
  view: RequestListView;
  title: string;
  description: string;
  createLabel: string;
  /** Màu nhãn tổng số đơn cạnh tiêu đề. */
  totalBadgeClass: string;
  statusOptions: { value: string; label: string }[];
  scopeOptions: Awaited<ReturnType<typeof getRequestListScopeOptions>>;
  pagination: ReturnType<typeof pageOf>["controls"];
  empty: { icon: LucideIcon; title: string; mineDescription: string };
  /** Danh sách đơn của trang hiện tại; chỉ hiện khi có đơn. */
  children: ReactNode;
};

/** Khung trang danh sách đơn, dùng chung cho nghỉ phép và ra ngoài: tiêu đề, tab, bộ lọc, xuất file, phân trang. */
export default function RequestListPage({
  user,
  view,
  title,
  description,
  createLabel,
  totalBadgeClass,
  statusOptions,
  scopeOptions,
  pagination,
  empty,
  children,
}: Props) {
  const { activeTab, dateFilter } = view;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-slate-200/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <a href="#all-requests" className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {title}
            </h1>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${totalBadgeClass}`}>
              {pagination.total.toLocaleString("vi-VN")} đơn
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {description}
          </p>
        </a>

        {view.canSubmit && activeTab === "mine" && (
          <Link
            href={`${view.basePath}/new`}
            className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 mouse:min-h-0 rounded-xl shadow-xs text-xs sm:text-sm font-bold text-white bg-brand hover:bg-brand-dark transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>{createLabel}</span>
          </Link>
        )}
      </div>

      {activeTab === "mine" && pagination.total > 0 && (
        <PushReminder reason="Bật thông báo để biết ngay khi đơn được duyệt" />
      )}

      {/* Tabs Switcher: Đơn của tôi / Toàn bộ đơn */}
      {view.hasScope && (
        <div className="flex items-center gap-2 bg-slate-200/60 p-1.5 rounded-xl w-fit">
          {view.canSubmit && (
            <Link
              href={view.tabHref("mine")}
              className={`inline-flex min-h-11 items-center px-4 py-2 text-xs mouse:min-h-0 sm:text-sm font-bold rounded-lg transition-all ${
                activeTab === "mine"
                  ? "bg-white text-brand shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Đơn của tôi
            </Link>
          )}
          <Link
            href={view.tabHref("scope")}
            className={`inline-flex min-h-11 items-center px-4 py-2 text-xs mouse:min-h-0 sm:text-sm font-bold rounded-lg transition-all ${
              activeTab === "scope"
                ? "bg-white text-brand shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {hasRole(user, "MANAGER")
              ? "Đơn phòng ban"
              : hasRole(user, "TEAM_LEAD")
                ? "Đơn trong team"
                : "Toàn bộ đơn công ty"}
          </Link>
        </div>
      )}

      {/* Scope Filter Bar */}
      {activeTab === "scope" && (
        <MobileCollapse
          label={view.activeFilterCount > 0 ? `Bộ lọc danh sách (${view.activeFilterCount} đang áp dụng)` : "Bộ lọc danh sách"}
        >
          <ScopeFilterForm
            basePath={view.basePath}
            status={view.status}
            departmentId={view.departmentId}
            teamId={view.teamId}
            employeeId={view.employeeId}
            pageSize={view.pageSize}
            dateFilter={dateFilter}
            departments={scopeOptions.departments}
            teams={scopeOptions.teams}
            users={scopeOptions.users}
          />
        </MobileCollapse>
      )}

      {/* Chưa lọc ngày thì mặc định xuất cả năm nay. */}
      <MobileCollapse label="Xuất danh sách ra Excel / CSV">
        <ExportForm
          params={view.exportParams}
          fromDate={dateFilter.fromDate || `${dateFilter.year}-01-01`}
          toDate={dateFilter.toDate || `${dateFilter.year}-12-31`}
        />
      </MobileCollapse>

      {/* Filter Status Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {statusOptions.map((f) => {
          const isActive = view.status === f.value;
          return (
            <Link
              key={f.value}
              href={view.statusHref(f.value)}
              className={`inline-flex min-h-11 items-center px-3.5 py-1.5 text-xs mouse:min-h-0 font-bold rounded-xl whitespace-nowrap transition-all ${
                isActive
                  ? "bg-brand text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      {/* Main Request Table Card */}
      <div id="all-requests" className="scroll-mt-20">
        {pagination.total > 0 ? (
          children
        ) : (
          <EmptyState
            icon={empty.icon}
            title={empty.title}
            description={
              activeTab === "scope"
                ? "Không có đơn nào phù hợp với bộ lọc hiện tại trong phạm vi của bạn."
                : view.status === "ALL"
                  ? empty.mineDescription
                  : "Không có đơn nào phù hợp với bộ lọc hiện tại."
            }
            action={
              activeTab === "mine" && view.canSubmit && view.status === "ALL" && (
                <Link href={`${view.basePath}/new`} className={buttonClassName({ size: "sm", className: "px-4" })}>
                  <Plus className="h-4 w-4" aria-hidden />
                  Tạo đơn đầu tiên
                </Link>
              )
            }
          />
        )}
      </div>
      {pagination.total > 0 && (
        <PaginationControls
          standalone
          basePath={view.basePath}
          params={view.pageParams}
          hash="all-requests"
          {...pagination}
        />
      )}
    </div>
  );
}
