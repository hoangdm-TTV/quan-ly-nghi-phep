import type {
  AbsenceTrendGrouping,
  AbsenceTrendItem,
  HrAdvancedReport,
  ScopeReport,
  DashboardStatusFilters,
} from "@/lib/dashboard/queries";
import AbsenceTrendChart from "./advanced-report/absence-trend-chart";
import DepartmentBreakdown from "./advanced-report/department-breakdown";
import LongLeaveList from "./advanced-report/long-leave-list";
import OutOfficeTracking from "./advanced-report/out-office-tracking";
import TopLeaveList from "./advanced-report/top-leave-list";

/** Báo cáo chuyên sâu ở Tổng quan: chỉ xếp bố cục, từng khối nằm ở ./advanced-report/. */
export default function AdvancedReportSection({
  report,
  scopeReport,
  trend,
  trendGrouping,
  reportFrom,
  reportTo,
  statusFilters,
}: {
  report: HrAdvancedReport;
  scopeReport: ScopeReport;
  trend: AbsenceTrendItem[];
  trendGrouping: AbsenceTrendGrouping;
  reportFrom?: string;
  reportTo?: string;
  statusFilters: DashboardStatusFilters;
}) {
  const filter = { reportFrom, reportTo, statusFilters };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <AbsenceTrendChart trend={trend} trendGrouping={trendGrouping} filter={filter} />
        <DepartmentBreakdown scopeReport={scopeReport} filter={filter} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <LongLeaveList report={report} filter={filter} />
        <TopLeaveList report={report} filter={filter} />
      </div>

      <OutOfficeTracking report={report} scopeReport={scopeReport} filter={filter} />
    </div>
  );
}
