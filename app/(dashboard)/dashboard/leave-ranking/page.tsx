import Link from "next/link";
import { redirect } from "next/navigation";
import { UsersRound } from "lucide-react";
import { requireAuth } from "@/lib/auth/permissions";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import {
  canViewAdvancedReport,
  getLeaveRanking,
  type DashboardStatusFilters,
} from "@/lib/dashboard/queries";
import {
  isDashboardLeaveStatus,
  leaveReportStatusOptions,
} from "@/lib/dashboard/report-filter-options";
import {
  buildLeaveDetailsHref,
  buildLeaveRankingHref,
} from "@/lib/dashboard/detail-links";
import { formatIsoDateVN } from "@/lib/date-time";
import SimplePagination from "@/components/shared/simple-pagination";

const PAGE_SIZE = 25;

function validDate(value?: string): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

function formatDays(value: number): string {
  return value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

export default async function LeaveRankingPage(
  props: {
    searchParams?: Promise<{
      from?: string;
      to?: string;
      leaveStatus?: string;
      page?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  if (!canViewAdvancedReport(user)) redirect("/");

  const fromDate = validDate(searchParams?.from);
  const toDate = validDate(searchParams?.to);
  const leaveStatus: DashboardStatusFilters["leaveStatus"] =
    isDashboardLeaveStatus(searchParams?.leaveStatus)
      ? searchParams.leaveStatus
      : "ALL";
  const page = Math.max(1, Math.min(100000, Number(searchParams?.page) || 1));

  const { items, total } = await getLeaveRanking(user, {
    fromDate,
    toDate,
    statusFilters: { leaveStatus, outOfficeStatus: "ALL" },
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });
  const rankOffset = (page - 1) * PAGE_SIZE;
  const hasNext = rankOffset + items.length < total;

  const backParams = new URLSearchParams();
  if (fromDate || toDate) {
    backParams.set("view", "range");
    if (fromDate) backParams.set("from", fromDate);
    if (toDate) backParams.set("to", toDate);
  }
  if (leaveStatus !== "ALL") backParams.set("leaveStatus", leaveStatus);
  const backHref = `/${backParams.toString() ? `?${backParams}` : ""}`;

  const periodLabel =
    fromDate || toDate
      ? `${fromDate ? formatIsoDateVN(fromDate) : "đầu kỳ"} → ${
          toDate ? formatIsoDateVN(toDate) : "hiện tại"
        }`
      : "toàn bộ thời gian";
  const statusLabel =
    leaveStatus === "ALL"
      ? "đơn đã duyệt"
      : `đơn "${
          leaveReportStatusOptions.find((o) => o.value === leaveStatus)
            ?.label ?? leaveStatus
        }"`;
  const detailsHref = (employeeId: string) =>
    buildLeaveDetailsHref({ leaveStatus, fromDate, toDate, employeeId });

  return (
    <main className="mx-auto max-w-4xl space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center text-xs font-semibold text-emerald-800 hover:underline sm:min-h-0"
        >
          ← Quay lại tổng quan
        </Link>
        <h1 className="mt-2 flex items-center gap-2 text-2xl font-black text-slate-900">
          <UsersRound className="h-6 w-6 shrink-0 text-emerald-700" />
          Nghỉ nhiều nhất
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Xếp theo tổng ngày nghỉ ({statusLabel}) · {periodLabel} · phạm vi{" "}
          {getUserDataScopeLabel(user)}.
        </p>
      </header>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            Chưa có dữ liệu trong kỳ.
          </p>
        ) : (
          <>
            {/* Điện thoại: dạng thẻ */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {items.map((item, index) => (
                <li key={item.employeeId}>
                  <Link
                    href={detailsHref(item.employeeId)}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-emerald-50"
                  >
                    <span className="w-7 shrink-0 text-sm text-slate-400">
                      {rankOffset + index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-900">
                        {item.employeeName}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {item.departmentName}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-base font-black tabular-nums text-slate-900">
                        {formatDays(item.leaveDays)} ngày
                      </span>
                      <span className="block text-xs text-slate-500">
                        {item.leaveRequests} đơn
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Máy tính/tablet: dạng bảng */}
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="w-12 px-4 py-3 text-left font-semibold">#</th>
                  <th className="px-4 py-3 text-left font-semibold">Nhân viên</th>
                  <th className="px-4 py-3 text-left font-semibold">Phòng ban</th>
                  <th className="px-4 py-3 text-right font-semibold">Ngày</th>
                  <th className="px-4 py-3 text-right font-semibold">Đơn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, index) => (
                  <tr key={item.employeeId} className="hover:bg-emerald-50">
                    <td className="px-4 py-3 text-slate-400">
                      {rankOffset + index + 1}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={detailsHref(item.employeeId)}
                        className="font-semibold text-slate-900 hover:text-emerald-800 hover:underline"
                      >
                        {item.employeeName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.departmentName}
                    </td>
                    <td className="px-4 py-3 text-right text-base font-black tabular-nums text-slate-900">
                      {formatDays(item.leaveDays)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-600">
                      {item.leaveRequests}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <SimplePagination
        page={page}
        hasNext={hasNext}
        hrefFor={(p) =>
          buildLeaveRankingHref({ leaveStatus, fromDate, toDate, page: p })
        }
        summary={
          <>
            Trang {page} · {total} người
          </>
        }
      />
    </main>
  );
}
