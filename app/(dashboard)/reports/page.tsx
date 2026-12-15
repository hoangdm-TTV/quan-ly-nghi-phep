import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/permissions";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { canViewAdvancedReport } from "@/lib/dashboard/queries";
import { getVietnamCurrentDate, getWeekDateRange } from "@/lib/dashboard/date-filter";
import { getFilterOptionsInScope } from "@/lib/db/queries/users";
import { formatIsoDateVN } from "@/lib/date-time";
import { activeHeadcounts, getAttendanceReport, getLeaveReport } from "@/lib/reports/queries";
import { combineReports } from "@/lib/reports/combine";
import { daysBetween } from "@/lib/reports/period";
import {
  MAX_REPORT_RANGE_DAYS,
  type ReportFilters,
  type ReportGrouping,
  type ReportTab,
} from "@/lib/reports/types";
import ReportFilterBar from "@/components/reports/report-filter-bar";
import LeaveReportView from "@/components/reports/leave-report-view";
import AttendanceReportView from "@/components/reports/attendance-report-view";
import CombinedReportView from "@/components/reports/combined-report-view";

export const metadata = { title: "Báo cáo" };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validDate(value?: string): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function monthRange(iso: string) {
  const [year, month] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { fromDate: `${iso.slice(0, 7)}-01`, toDate: last };
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams?: {
    tab?: string;
    grouping?: string;
    from?: string;
    to?: string;
    departmentId?: string;
    teamId?: string;
  };
}) {
  const user = await requireAuth();
  if (!canViewAdvancedReport(user)) redirect("/");

  const today = getVietnamCurrentDate();
  const thisMonth = monthRange(today);
  const tab: ReportTab =
    searchParams?.tab === "attendance" || searchParams?.tab === "combined"
      ? searchParams.tab
      : "leave";

  let fromDate = validDate(searchParams?.from) ?? thisMonth.fromDate;
  let toDate = validDate(searchParams?.to) ?? thisMonth.toDate;
  if (fromDate > toDate) [fromDate, toDate] = [toDate, fromDate];
  const rangeTrimmed = daysBetween(fromDate, toDate) >= MAX_REPORT_RANGE_DAYS;
  if (rangeTrimmed) fromDate = addDays(toDate, -(MAX_REPORT_RANGE_DAYS - 1));

  const span = daysBetween(fromDate, toDate);
  const requestedGrouping = searchParams?.grouping;
  const grouping: ReportGrouping =
    requestedGrouping === "day" || requestedGrouping === "week" || requestedGrouping === "month"
      ? requestedGrouping
      : span <= 31
        ? "day"
        : span <= 92
          ? "week"
          : "month";
  const departmentId = UUID_PATTERN.test(searchParams?.departmentId ?? "")
    ? searchParams?.departmentId
    : undefined;
  const teamId = UUID_PATTERN.test(searchParams?.teamId ?? "") ? searchParams?.teamId : undefined;

  const filters: ReportFilters = { fromDate, toDate, grouping, departmentId, teamId };

  const isCombined = tab === "combined";
  const [options, leaveReport, attendanceReport, headcounts] = await Promise.all([
    getFilterOptionsInScope(user),
    tab === "leave" || isCombined ? getLeaveReport(user, filters) : null,
    tab === "attendance" || isCombined ? getAttendanceReport(user, filters) : null,
    isCombined ? activeHeadcounts(user, filters) : null,
  ]);
  const combinedReport =
    isCombined && leaveReport && attendanceReport && headcounts
      ? combineReports(leaveReport, attendanceReport, headcounts)
      : null;

  const hrefWith = (
    overrides: Partial<Record<"tab" | "grouping" | "from" | "to" | "departmentId", string>>,
  ) => {
    const params = new URLSearchParams({
      tab,
      grouping,
      from: fromDate,
      to: toDate,
    });
    if (departmentId) params.set("departmentId", departmentId);
    if (teamId && !overrides.departmentId) params.set("teamId", teamId);
    for (const [key, value] of Object.entries(overrides)) params.set(key, value);
    return `/reports?${params.toString()}`;
  };

  const departmentHref = (id: string) => hrefWith({ departmentId: id });

  const week = getWeekDateRange(today);
  const lastMonth = monthRange(addDays(thisMonth.fromDate, -1));
  const presetRanges: Array<{ label: string; fromDate: string; toDate: string; grouping: ReportGrouping }> = [
    { label: "Hôm nay", fromDate: today, toDate: today, grouping: "day" },
    { label: "Tuần này", ...week, grouping: "day" },
    { label: "Tháng này", ...thisMonth, grouping: "day" },
    { label: "Tháng trước", ...lastMonth, grouping: "day" },
    {
      label: "3 tháng gần đây",
      fromDate: monthRange(addDays(lastMonth.fromDate, -1)).fromDate,
      toDate: thisMonth.toDate,
      grouping: "week",
    },
    { label: "Năm nay", fromDate: `${today.slice(0, 4)}-01-01`, toDate: `${today.slice(0, 4)}-12-31`, grouping: "month" },
  ];
  const presets = presetRanges.map((preset) => ({
    label: preset.label,
    href: hrefWith({ from: preset.fromDate, to: preset.toDate, grouping: preset.grouping }),
    active: preset.fromDate === fromDate && preset.toDate === toDate,
  }));

  const tabs: Array<{ value: ReportTab; label: string }> = [
    { value: "leave", label: "Nghỉ phép" },
    { value: "attendance", label: "Ra ngoài · Đi muộn · Về sớm" },
    { value: "combined", label: "Tổng hợp" },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-4">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h1 className="text-2xl font-black text-slate-900">Báo cáo</h1>
        <p className="mt-1 text-sm text-slate-600">
          Phạm vi {getUserDataScopeLabel(user)} · {formatIsoDateVN(fromDate)} – {formatIsoDateVN(toDate)}
          {" · "}chỉ tính đơn đã duyệt
        </p>
        {rangeTrimmed && (
          <p className="mt-2 text-xs font-semibold text-amber-700">
            Khoảng thời gian tối đa {MAX_REPORT_RANGE_DAYS} ngày, đã tự rút gọn.
          </p>
        )}
      </header>

      <nav className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1" aria-label="Loại báo cáo">
        {tabs.map((item) => (
          <Link
            key={item.value}
            href={hrefWith({ tab: item.value })}
            aria-current={tab === item.value ? "page" : undefined}
            className={`rounded-xl px-2 py-2.5 text-center text-xs font-bold leading-tight sm:px-3 sm:text-sm ${
              tab === item.value
                ? "bg-white text-emerald-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <ReportFilterBar
        key={`${fromDate}-${toDate}-${grouping}-${departmentId ?? ""}-${teamId ?? ""}`}
        tab={tab}
        grouping={grouping}
        fromDate={fromDate}
        toDate={toDate}
        departmentId={departmentId}
        teamId={teamId}
        departments={options.departments}
        teams={options.teams}
        presets={presets}
      />

      {combinedReport && leaveReport && attendanceReport && (
        <CombinedReportView
          leave={leaveReport}
          attendance={attendanceReport}
          combined={combinedReport}
          filters={filters}
          departmentHref={departmentHref}
        />
      )}
      {!isCombined && leaveReport && (
        <LeaveReportView report={leaveReport} filters={filters} departmentHref={departmentHref} />
      )}
      {!isCombined && attendanceReport && (
        <AttendanceReportView
          report={attendanceReport}
          filters={filters}
          departmentHref={departmentHref}
        />
      )}
    </main>
  );
}
