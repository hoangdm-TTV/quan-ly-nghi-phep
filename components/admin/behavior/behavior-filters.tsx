"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Form from "next/form";
import Link from "next/link";
import EmployeeCombobox from "@/components/shared/employee-combobox";
import {
  PeriodRangeFields,
  PeriodValueField,
  PeriodViewField,
  type PeriodFieldRenderer,
} from "@/components/shared/period-fields";
import remountOnUrlChange from "@/components/shared/remount-on-url-change";
import { buttonClassName } from "@/components/ui/button";
import { BEHAVIOR_DATE_VIEWS, type BehaviorSelection } from "@/lib/behavior/period";
import { BEHAVIOR_LEVELS, LEVEL_DISPLAY, type BehaviorLevel } from "@/lib/behavior/signals";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";

const fieldClass =
  "min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 mouse:min-h-10";
const labelClass = "mb-1 block text-xs font-semibold text-slate-700";
const YEAR_TYPING_PAUSE_MS = 400;

const renderField: PeriodFieldRenderer = ({ id, label, control }) => (
  <div className="min-w-0">
    <label htmlFor={id} className={labelClass}>{label}</label>
    {control}
  </div>
);

type PeopleFilter = {
  employeeLabel: string;
  departmentId: string;
  employeeId: string;
  departments: Array<{ id: string; name: string }>;
  employees: Array<{ id: string; full_name: string; department_id: string | null }>;
};

type Props = {
  action: string;
  hiddenParams?: Record<string, string>;
  selection: BehaviorSelection;
  /** Bỏ trống ở trang của một người: chỉ còn lọc theo thời gian. */
  people?: PeopleFilter;
  /** false: phần không theo kỳ (kỳ đang chọn vẫn giữ trong `hiddenParams`). */
  showPeriod?: boolean;
  /** Bỏ trống ở phần không xếp mức. */
  level?: BehaviorLevel | "";
  /** Có giá trị khi đang lọc: hiện nút Xóa lọc. */
  clearHref?: string;
};

/** Đổi lựa chọn nào là lọc ngay lựa chọn đó. */
function BehaviorFilters({
  action,
  hiddenParams = {},
  selection,
  showPeriod = true,
  people,
  level,
  clearHref,
}: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const yearTimer = useRef<number | undefined>(undefined);
  const cancelYearTimer = () => window.clearTimeout(yearTimer.current);
  useEffect(() => cancelYearTimer, []);

  const [values, setValues] = useState({
    view: selection.view as string,
    dayDate: selection.dayDate,
    weekDate: selection.weekDate,
    fromDate: selection.fromDate,
    toDate: selection.toDate,
    departmentId: people?.departmentId ?? "",
    employeeId: people?.employeeId ?? "",
  });
  const view = BEHAVIOR_DATE_VIEWS.find((item) => item === values.view) ?? "month";
  const submit = () => formRef.current?.requestSubmit();
  const change = (patch: Partial<typeof values>) => {
    // Form đọc giá trị từ DOM nên phải vẽ xong giá trị mới rồi mới gửi.
    flushSync(() => setValues((current) => ({ ...current, ...patch })));
    // Đang gõ dở ngày thì ô ngày rỗng: chờ gõ xong, nếu gửi luôn sẽ mất chữ đang gõ.
    if (Object.entries(patch).some(([key, value]) => key.endsWith("Date") && !value)) return;
    submit();
  };
  const selectable = people?.employees.filter(
    ({ department_id }) => !values.departmentId || (department_id ?? UNASSIGNED_FILTER) === values.departmentId,
  );

  return (
    <Form
      ref={formRef}
      action={action}
      scroll={false}
      prefetch={false}
      onSubmit={cancelYearTimer}
      aria-label="Lọc theo thời gian, phòng ban và nhân viên"
      className="grid grid-cols-2 items-end gap-3 md:grid-cols-3 lg:grid-cols-4"
    >
      {Object.entries(hiddenParams).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {showPeriod && (
        <>
          <PeriodViewField
            id="behavior-view"
            view={view}
            views={BEHAVIOR_DATE_VIEWS}
            onViewChange={(next) => change({ view: next })}
            controlClassName={fieldClass}
            renderField={renderField}
          />
          <PeriodValueField
            view={view}
            ids={{ dayDate: "behavior-day", weekDate: "behavior-week", month: "behavior-month", year: "behavior-year" }}
            dayDate={{ value: values.dayDate, onChange: (dayDate) => change({ dayDate }) }}
            weekDate={{ value: values.weekDate, onChange: (weekDate) => change({ weekDate }) }}
            month={{
              defaultValue: selection.month,
              onChange: (event) => {
                if (event.target.value) submit();
              },
            }}
            year={{
              defaultValue: selection.year,
              onChange: (event) => {
                cancelYearTimer();
                if (/^\d{4}$/.test(event.target.value)) {
                  yearTimer.current = window.setTimeout(submit, YEAR_TYPING_PAUSE_MS);
                }
              },
            }}
            controlClassName={fieldClass}
            renderField={renderField}
          />
          {view === "range" && (
            <PeriodRangeFields
              ids={{ from: "behavior-from", to: "behavior-to" }}
              range={values}
              onRangeChange={change}
              controlClassName={fieldClass}
              renderField={renderField}
            />
          )}
        </>
      )}
      {people && (
        <>
          <div className="min-w-0">
            <label htmlFor="behavior-department" className={labelClass}>Phòng ban</label>
            <select
              id="behavior-department"
              name="departmentId"
              value={values.departmentId}
              // Người đang chọn có thể không thuộc phòng ban mới.
              onChange={(event) => change({ departmentId: event.target.value, employeeId: "" })}
              className={fieldClass}
            >
              <option value="">Tất cả phòng ban</option>
              {people.departments.map(({ id, name }) => (
                <option key={id} value={id}>{name}</option>
              ))}
              <option value={UNASSIGNED_FILTER}>Chưa phân phòng ban</option>
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="behavior-employee" className={labelClass}>{people.employeeLabel}</label>
            <EmployeeCombobox
              id="behavior-employee"
              users={selectable ?? []}
              value={values.employeeId}
              onChange={(employeeId) => change({ employeeId })}
              className={fieldClass}
              placeholder="Gõ tên..."
            />
          </div>
        </>
      )}
      {level !== undefined && (
        <div className="min-w-0">
          <label htmlFor="behavior-level" className={labelClass}>Mức</label>
          <select id="behavior-level" name="level" defaultValue={level} onChange={submit} className={fieldClass}>
            <option value="">Tất cả mức</option>
            {BEHAVIOR_LEVELS.map((item) => (
              <option key={item} value={item}>{LEVEL_DISPLAY[item].label}</option>
            ))}
          </select>
        </div>
      )}
      {clearHref && (
        <Link
          href={clearHref}
          scroll={false}
          prefetch={false}
          className={buttonClassName({ variant: "secondary" })}
        >
          Xóa lọc
        </Link>
      )}
    </Form>
  );
}

export default remountOnUrlChange(BehaviorFilters, ({ selection, people, level }) => [
  ...Object.values(selection),
  people?.departmentId,
  people?.employeeId,
  level,
]);
