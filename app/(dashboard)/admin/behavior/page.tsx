import Link from "next/link";
import { redirect } from "next/navigation";
import { Settings } from "lucide-react";
import AppTab from "@/components/admin/behavior/app-tab";
import ApproversTab from "@/components/admin/behavior/approvers-tab";
import BehaviorFilters from "@/components/admin/behavior/behavior-filters";
import DepartmentsTab from "@/components/admin/behavior/departments-tab";
import DueReviews from "@/components/admin/behavior/due-reviews";
import {
  BEHAVIOR_PATH,
  BEHAVIOR_SETTINGS_PATH,
  behaviorHref,
  dateParams,
} from "@/components/admin/behavior/links";
import PraiseTab from "@/components/admin/behavior/praise-tab";
import RulesNote from "@/components/admin/behavior/rules-note";
import SegmentedLinks from "@/components/admin/behavior/segmented-links";
import StaffTab from "@/components/admin/behavior/staff-tab";
import { buttonClassName } from "@/components/ui/button";
import { canManageHr } from "@/lib/auth/admin-account";
import { requireAuth } from "@/lib/auth/permissions";
import { behaviorRange } from "@/lib/behavior/period";
import { getAttendanceCoverage, getBehaviorEmployees } from "@/lib/behavior/queries";
import { getBehaviorSettings } from "@/lib/behavior/settings-store";
import {
  BEHAVIOR_TABS,
  filterEmployees,
  parseBehaviorView,
  type BehaviorTab,
  type BehaviorViewParams,
} from "@/lib/behavior/view";
import { formatIsoDateRangeVN } from "@/lib/date-time";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import { parsePageRequest, type PageParams } from "@/lib/pagination";

export const metadata = { title: "Đánh giá hành vi" };

export default async function BehaviorPage(props: {
  searchParams?: Promise<BehaviorViewParams & PageParams>;
}) {
  const user = await requireAuth();
  if (!canManageHr(user)) redirect("/");

  const params = (await props.searchParams) ?? {};
  const today = getVietnamDateOnly();
  const view = parseBehaviorView(params, today);
  const { tab } = view;
  const pageRequest = parsePageRequest(params);
  const range = behaviorRange(view.selection, today);
  // Hai phần so sánh số dấu hiệu giữa kỳ này và kỳ trước.
  const isCompared = tab === "staff" || tab === "departments";

  const [everyone, settings, coverage] = await Promise.all([
    getBehaviorEmployees(),
    getBehaviorSettings(),
    getAttendanceCoverage(range),
  ]);
  const departments = [
    ...new Map(everyone.flatMap((e) => (e.department_id ? [[e.department_id, e.department_name ?? ""] as const] : []))),
  ]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  const employees = filterEmployees(everyone, view);
  const isFiltered = Boolean(view.departmentId || view.employeeId || view.level);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Đánh giá hành vi</h1>
            <p className="mt-1 text-sm text-slate-600">
              Ai đang có thói quen cần nhắc và vì sao. Chỉ Admin xem được trang này.
            </p>
          </div>
          <Link
            href={BEHAVIOR_SETTINGS_PATH}
            className={buttonClassName({ variant: "secondary", size: "sm", className: "shrink-0" })}
          >
            <Settings className="h-3.5 w-3.5" aria-hidden />
            Cài đặt
          </Link>
        </div>
        <SegmentedLinks
          label="Nội dung"
          items={(Object.keys(BEHAVIOR_TABS) as BehaviorTab[]).map((key) => ({
            label: BEHAVIOR_TABS[key],
            // Người đang chọn có thể không có ở phần Người duyệt, và ngược lại.
            href: behaviorHref({ ...view, tab: key, employeeId: "", level: "" }),
            active: key === tab,
          }))}
        />
        <BehaviorFilters
          action={BEHAVIOR_PATH}
          hiddenParams={{
            ...(tab === "staff" ? {} : { tab }),
            pageSize: String(pageRequest.pageSize),
            ...(tab === "praise" ? dateParams(view.selection) : {}),
          }}
          showPeriod={tab !== "praise"}
          selection={view.selection}
          people={
            tab === "departments"
              ? undefined
              : {
                  employeeLabel: tab === "approvers" ? "Người duyệt" : "Nhân viên",
                  departmentId: view.departmentId,
                  employeeId: view.employeeId,
                  departments,
                  employees: (tab === "approvers" ? everyone.filter((e) => e.is_approver) : everyone).map(
                    ({ id, full_name, department_id }) => ({ id, full_name, department_id }),
                  ),
                }
          }
          level={tab === "staff" ? view.level : undefined}
          clearHref={
            isFiltered && tab !== "departments" ? behaviorHref({ ...view, departmentId: "", employeeId: "", level: "" }) : undefined
          }
        />
        <p className="text-xs text-slate-500">
          {tab === "praise"
            ? "Phần này tính tới hết tháng trước, không theo kỳ."
            : `Kỳ đang xem: ${formatIsoDateRangeVN(range.fromDate, range.toDate)}.`}
          {isCompared && ` Kỳ trước để so sánh: ${formatIsoDateRangeVN(range.previousFrom, range.previousTo)}.`}
          {isCompared &&
            coverage.current &&
            !coverage.previous &&
            " Kỳ trước chưa có giờ chấm công nên số tăng, giảm chỉ để tham khảo."}
        </p>
      </header>

      {tab === "staff" && (
        <>
          <DueReviews today={today} selection={view.selection} />
          <RulesNote settings={settings} />
          <StaffTab
            view={view}
            range={range}
            pageRequest={pageRequest}
            employees={employees}
            settings={settings}
            coverage={coverage}
          />
        </>
      )}
      {tab === "departments" && (
        <DepartmentsTab view={view} range={range} employees={everyone} settings={settings} />
      )}
      {tab === "praise" && (
        <PraiseTab view={view} today={today} pageRequest={pageRequest} employees={employees} settings={settings} />
      )}
      {tab === "approvers" && <ApproversTab range={range} filter={view} />}
      {tab === "app" && <AppTab view={view} range={range} pageRequest={pageRequest} employees={employees} />}
    </div>
  );
}
