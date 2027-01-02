import { Fragment } from "react";
import { redirect } from "next/navigation";
import { Banknote, Search } from "lucide-react";
import ChoiceLinks from "@/components/payroll/choice-links";
import Fold from "@/components/payroll/fold";
import LevelEditor from "@/components/payroll/level-editor";
import PayslipCard from "@/components/payroll/payslip-card";
import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import MonthLinks from "@/components/timesheet/month-links";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import ProvisionalNotice, { ComputedNotice } from "@/components/timesheet/provisional-notice";
import Button from "@/components/ui/button";
import { requireAuth } from "@/lib/auth/permissions";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { paginate, parsePageRequest } from "@/lib/pagination";
import { calculatePayslip } from "@/lib/payroll/calculator";
import { positionGroups, positionKey } from "@/lib/payroll/positions";
import { getPayrollMonths, getPayrollPeople } from "@/lib/payroll/queries";
import { DEFAULT_RATES, hasAnyValue, mergeSettings, resolveSettings, type PartialSettings } from "@/lib/payroll/settings";
import { getPayrollDepartments, getPersonalSettings, getPositionSettings } from "@/lib/payroll/store";
import { ratesSummary, salarySummary, summarize } from "@/lib/payroll/summary";
import { START_MONTH, selectableMonths, versionAt, type Version } from "@/lib/payroll/versions";
import { rankByName } from "@/lib/search/name-search";
import { validMonth } from "@/lib/timesheet/month";

export const metadata = { title: "Bảng lương" };

const BASE_PATH = "/timesheet/payroll";

/** Giá trị `position` trên URL cho người chưa có chức vụ. */
const NO_POSITION = "none";
const sharedText = salarySummary("Theo mức chung của phòng");
const personalText = salarySummary("Theo mức của chức vụ hoặc của phòng");

export default async function PayrollPage(props: {
  searchParams?: Promise<{ month?: string; departmentId?: string; position?: string; q?: string; page?: string; pageSize?: string }>;
}) {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) redirect("/");

  const searchParams = (await props.searchParams) ?? {};
  const [months, departments] = await Promise.all([getPayrollMonths(), getPayrollDepartments()]);
  const requested = validMonth(searchParams.month);
  const selected = months.find((item) => item.month === requested) ?? months[0];
  // Chưa chọn phòng thì mở phòng đã có mức lương.
  const department =
    departments.find((item) => item.id === searchParams.departmentId) ??
    departments.find((item) => item.settings.length > 0) ??
    departments[0];
  const q = typeof searchParams.q === "string" ? searchParams.q.trim().slice(0, 100) : "";
  const noVersions = new Map<string, Version<PartialSettings>[]>();
  const [{ people, lastDay, unassigned }, personal, byPosition] =
    selected && department
      ? await Promise.all([
          getPayrollPeople(selected, department.id), getPersonalSettings(department.id), getPositionSettings(department.id),
        ])
      : [{ people: [], lastDay: 0, unassigned: 0 }, noVersions, noVersions];
  const currentMonth = getVietnamCurrentDate().slice(0, 7);
  const month = selected?.month ?? currentMonth;
  const formMonths = selectableMonths(months.map((item) => item.month), currentMonth);
  const shared = department ? versionAt(department.settings, month) : null;
  const savedRates = department ? versionAt(department.rates, month) : null;
  const rates = savedRates?.values ?? DEFAULT_RATES;
  const groups = positionGroups(people, byPosition.keys());
  const paramOf = (key: string) => key || NO_POSITION;
  const group = groups.find((item) => paramOf(item.key) === searchParams.position);
  const levelOf = (key: string) => versionAt(byPosition.get(key) ?? [], month);
  const groupVersions = group ? (byPosition.get(group.key) ?? []) : [];

  const inGroup = groups.flatMap(({ key }) =>
    group && group.key !== key ? [] : people.filter((person) => positionKey(person.position) === key),
  );
  const found = rankByName(inGroup, q, (person) => person.name, (person) => person.code ?? "");
  const { items, controls } = paginate(found, parsePageRequest(searchParams));

  const hrefOf = (params: { month?: string; departmentId?: string; position?: string }) =>
    `${BASE_PATH}?${new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])))}`;
  const position = group && paramOf(group.key);

  return (
    <main className="mx-auto max-w-7xl space-y-4">
      <TimesheetPageHeader
        title={department ? `Bảng lương – ${department.name}` : "Bảng lương"}
        description="Tạm tính từ bảng công theo mẫu phiếu lương của Kế toán. Lương chính thức vẫn theo Kế toán."
      />
      {selected && (
        <MonthLinks
          months={months.map((item) => item.month)}
          selected={selected.month}
          hrefs={months.map((item) => hrefOf({ month: item.month, departmentId: department?.id, position }))}
        />
      )}
      {department && (
        <ChoiceLinks
          label="Chọn phòng ban"
          choices={departments.map((item) => ({
            key: item.id,
            label: item.name,
            note: item.settings.length ? undefined : "(chưa có mức chung)",
            href: hrefOf({ month: selected?.month, departmentId: item.id }),
            isCurrent: item.id === department.id,
          }))}
        />
      )}
      {department && groups.length > 0 && (
        <ChoiceLinks
          label="Chọn chức vụ"
          choices={[
            {
              key: "all",
              label: "Mọi chức vụ",
              note: `(${people.length})`,
              href: hrefOf({ month: selected?.month, departmentId: department.id }),
              isCurrent: !group,
            },
            ...groups.map(({ key, label, count }) => ({
              key: paramOf(key),
              label,
              note: `(${count})${byPosition.has(key) ? " · có mức" : ""}`,
              href: hrefOf({ month: selected?.month, departmentId: department.id, position: paramOf(key) }),
              isCurrent: group?.key === key,
            })),
          ]}
        />
      )}
      {department && (
        <div key={`${department.id}-${position}-${month}`} className="space-y-3">
          {group?.key ? (
            <Fold title={`Mức lương của chức vụ ${group.label}`} isOpen={!levelOf(group.key)} className="rounded-2xl shadow-xs">
              <LevelEditor
                kind="position"
                id={department.id}
                position={group.key}
                values={levelOf(group.key) && { ...levelOf(group.key)!.values }}
                placeholders={shared && { ...shared.values }}
                months={formMonths}
                defaultFrom={shared || groupVersions.length ? month : START_MONTH}
                versions={summarize(groupVersions, sharedText)}
                current={levelOf(group.key)?.from ?? null}
              />
            </Fold>
          ) : (
            <>
              <Fold
                title={`Mức lương chung của ${department.name}`}
                isOpen={!shared && personal.size === 0 && byPosition.size === 0}
                className="rounded-2xl shadow-xs"
              >
                <LevelEditor
                  kind="shared"
                  id={department.id}
                  values={shared && { ...shared.values }}
                  months={formMonths}
                  // Lần đầu nhập thì tính cho mọi tháng; về sau chọn sẵn tháng đang xem để không đổi các tháng cũ.
                  defaultFrom={department.settings.length ? month : START_MONTH}
                  versions={summarize(department.settings, sharedText)}
                  current={shared?.from ?? null}
                />
              </Fold>
              <Fold title={`Hệ số tính lương của ${department.name}`} className="rounded-2xl shadow-xs">
                <LevelEditor
                  kind="rates"
                  id={department.id}
                  values={{ ...rates }}
                  months={formMonths}
                  defaultFrom={month}
                  versions={summarize(department.rates, ratesSummary)}
                  current={savedRates?.from ?? null}
                />
              </Fold>
            </>
          )}
        </div>
      )}
      {selected &&
        (selected.status === "COMPUTED" ? (
          <ComputedNotice updatedAt={selected.updatedAt} lastDay={lastDay} />
        ) : (
          <ProvisionalNotice status={selected.status} hasTotals updatedAt={selected.updatedAt} />
        ))}
      {unassigned > 0 && (
        <p className="text-sm text-slate-600">
          {unassigned} người trong bảng công tháng này chưa có tài khoản hoặc phòng ban nên chưa tính lương ở phòng nào.
        </p>
      )}
      {!department || !selected || people.length === 0 ? (
        <EmptyState
          icon={Banknote}
          title={department ? `Chưa có công của ${department.name} trong tháng này` : "Chưa có phòng ban nào"}
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <form action={BASE_PATH} className="flex gap-2 border-b border-slate-200 p-3 sm:p-4">
            <input type="hidden" name="month" value={selected.month} />
            <input type="hidden" name="departmentId" value={department.id} />
            {position && <input type="hidden" name="position" value={position} />}
            <input type="hidden" name="pageSize" value={controls.pageSize} />
            <input
              key={q}
              type="search"
              name="q"
              // Bấm Back: trình duyệt không tự điền lại chữ cũ khi danh sách đã bỏ lọc.
              autoComplete="off"
              defaultValue={q}
              aria-label="Tìm theo tên hoặc mã nhân viên"
              placeholder="Tìm theo tên hoặc mã nhân viên"
              className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm sm:max-w-sm"
            />
            <Button type="submit" variant="secondary" icon={Search}>Tìm</Button>
          </form>
          {items.length === 0 && <EmptyState variant="inline" title="Không tìm thấy nhân viên phù hợp." />}
          {items.map((person, index) => {
            const key = positionKey(person.position);
            // Đang tìm thì xếp theo độ khớp tên, không chia theo chức vụ.
            const startsGroup = !group && !q && (index === 0 || positionKey(items[index - 1].position) !== key);
            const versions = personal.get(person.userId) ?? [];
            const own = versionAt(versions, month);
            const positionLevel = levelOf(key);
            const settings = resolveSettings([own?.values, positionLevel?.values, shared?.values]);
            const level = own && hasAnyValue(own.values)
              ? "personal"
              : positionLevel && hasAnyValue(positionLevel.values) ? "position" : null;
            return (
              <Fragment key={`${person.id}-${month}`}>
                {startsGroup && (
                  <h2 className="border-y border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 first-of-type:border-t-0 sm:px-4">
                    {groups.find((item) => item.key === key)?.label}
                  </h2>
                )}
                <PayslipCard
                  person={person}
                  payslip={settings && calculatePayslip(person, settings, rates, month)}
                  month={month}
                  level={level}
                >
                  <LevelEditor
                    kind="personal"
                    id={person.userId}
                    values={own && { ...own.values }}
                    placeholders={{ ...mergeSettings([positionLevel?.values, shared?.values]) }}
                    months={formMonths}
                    // Chưa tính được lương thì là nhập lần đầu: áp dụng cho mọi tháng.
                    defaultFrom={settings || versions.length ? month : START_MONTH}
                    versions={summarize(versions, personalText)}
                    current={own?.from ?? null}
                  />
                </PayslipCard>
              </Fragment>
            );
          })}
          <PaginationControls
            basePath={BASE_PATH}
            params={{ month: selected.month, departmentId: department.id, position, q }}
            {...controls}
          />
        </section>
      )}
    </main>
  );
}
