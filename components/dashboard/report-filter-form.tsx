"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Form from "next/form";
import type {
  DashboardLeaveStatus,
  DashboardOutOfficeStatus,
} from "@/lib/dashboard/queries";
import {
  leaveReportStatusOptions,
  outOfficeReportStatusOptions,
  type DashboardDateView,
} from "@/lib/dashboard/report-filter-options";
import {
  PeriodRangeFields,
  PeriodValueField,
  PeriodViewField,
  type PeriodFieldRenderer,
} from "@/components/shared/period-fields";
import remountOnUrlChange from "@/components/shared/remount-on-url-change";

const filterControlClassName =
  "mt-1 block min-h-11 w-full mouse:min-h-10 min-w-0 rounded-lg border border-slate-400 bg-white px-1.5 py-2 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 sm:px-2.5 sm:text-sm";

const renderReportField: PeriodFieldRenderer = ({ label, control }) => (
  <label className="block min-w-0 text-xs font-bold text-slate-700">
    {label}
    {control}
  </label>
);

type Props = {
  view: DashboardDateView;
  dayDate: string;
  weekDate: string;
  month: string;
  year: string;
  fromDate: string;
  toDate: string;
  leaveStatus: DashboardLeaveStatus;
  outOfficeStatus: DashboardOutOfficeStatus;
};

function ReportFilterForm({
  view,
  dayDate,
  weekDate,
  month,
  year,
  fromDate,
  toDate,
  leaveStatus,
  outOfficeStatus,
}: Props) {
  // Chỉ giữ state cho các ô đổi giao diện hoặc phụ thuộc nhau; ô còn lại để trình duyệt giữ.
  const [period, setPeriod] = useState({
    view,
    dayDate,
    weekDate,
    fromDate,
    toDate,
  });
  const formRef = useRef<HTMLFormElement>(null);
  const yearSubmitTimer = useRef<number | undefined>(undefined);
  const cancelYearSubmit = () => window.clearTimeout(yearSubmitTimer.current);

  useEffect(() => cancelYearSubmit, []);

  const submit = () => formRef.current?.requestSubmit();
  const changePeriod = (patch: Partial<typeof period>) => {
    // Form đọc giá trị từ DOM nên phải vẽ xong giá trị mới rồi mới gửi.
    flushSync(() => setPeriod((current) => ({ ...current, ...patch })));
    submit();
  };

  return (
    <Form
      ref={formRef}
      action="/"
      scroll={false}
      prefetch={false}
      onSubmit={cancelYearSubmit}
      className="grid w-full grid-flow-row grid-cols-2 items-end gap-2 sm:grid-cols-3 sm:gap-3 xl:max-w-5xl xl:grid-cols-5"
      aria-label="Lọc kỳ và trạng thái báo cáo trên trang tổng quan"
    >
      <PeriodViewField
        view={period.view}
        onViewChange={(nextView) => changePeriod({ view: nextView })}
        controlClassName={filterControlClassName}
        renderField={renderReportField}
      />

      <PeriodValueField
        view={period.view}
        ids={{ dayDate: "dashboard-day-date", weekDate: "dashboard-week-date" }}
        dayDate={{
          value: period.dayDate,
          onChange: (value) => changePeriod({ dayDate: value }),
        }}
        weekDate={{
          value: period.weekDate,
          onChange: (value) => changePeriod({ weekDate: value }),
        }}
        month={{ defaultValue: month, onChange: submit }}
        year={{
          defaultValue: year,
          onChange: (event) => {
            const nextYear = event.target.value;
            cancelYearSubmit();
            // Chờ gõ xong năm rồi mới gửi.
            if (/^\d{4}$/.test(nextYear) && Number(nextYear) >= 1900) {
              yearSubmitTimer.current = window.setTimeout(submit, 400);
            }
          },
        }}
        controlClassName={filterControlClassName}
        renderField={renderReportField}
      />

      {period.view === "range" && (
        <PeriodRangeFields
          ids={{ from: "dashboard-from-date", to: "dashboard-to-date" }}
          range={{ fromDate: period.fromDate, toDate: period.toDate }}
          onRangeChange={changePeriod}
          controlClassName={filterControlClassName}
          renderField={renderReportField}
        />
      )}

      <label className="block min-w-0 text-xs font-bold text-slate-700">
        Nghỉ phép
        <select
          name="leaveStatus"
          defaultValue={leaveStatus}
          onChange={submit}
          aria-label="Lọc trạng thái đơn nghỉ phép"
          className={filterControlClassName}
        >
          {leaveReportStatusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block min-w-0 text-xs font-bold text-slate-700">
        Ra ngoài
        <select
          name="outOfficeStatus"
          defaultValue={outOfficeStatus}
          onChange={submit}
          aria-label="Lọc trạng thái đơn ra ngoài"
          className={filterControlClassName}
        >
          {outOfficeReportStatusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </Form>
  );
}

export default remountOnUrlChange(ReportFilterForm, (props) =>
  Object.values(props),
);
