"use client";

import { useEffect, useRef, useState } from "react";
import type {
  DashboardLeaveStatus,
  DashboardOutOfficeStatus,
} from "@/lib/dashboard/queries";
import {
  isDashboardLeaveStatus,
  isDashboardOutOfficeStatus,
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

const filterControlClassName =
  "mt-1 block min-h-10 w-full min-w-0 rounded-lg border border-slate-400 bg-white px-1.5 py-2 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 sm:px-2.5 sm:text-sm";

const renderReportField: PeriodFieldRenderer = ({ label, control }) => (
  <label className="block min-w-0 text-xs font-bold text-slate-700">
    {label}
    {control}
  </label>
);

export default function ReportFilterForm({
  view,
  dayDate: initialDayDate,
  weekDate: initialWeekDate,
  month: initialMonth,
  year: initialYear,
  fromDate: initialFromDate,
  toDate: initialToDate,
  leaveStatus,
  outOfficeStatus,
}: {
  view: DashboardDateView;
  dayDate: string;
  weekDate: string;
  month: string;
  year: string;
  fromDate: string;
  toDate: string;
  leaveStatus: DashboardLeaveStatus;
  outOfficeStatus: DashboardOutOfficeStatus;
}) {
  const [selectedView, setSelectedView] = useState(view);
  const [dayDate, setDayDate] = useState(initialDayDate);
  const [weekDate, setWeekDate] = useState(initialWeekDate);
  const [month, setMonth] = useState(initialMonth);
  const [year, setYear] = useState(initialYear);
  const [fromDate, setFromDate] = useState(initialFromDate);
  const [toDate, setToDate] = useState(initialToDate);
  const [selectedLeaveStatus, setSelectedLeaveStatus] = useState(leaveStatus);
  const [selectedOutOfficeStatus, setSelectedOutOfficeStatus] =
    useState(outOfficeStatus);
  const formRef = useRef<HTMLFormElement>(null);
  const previousFilterValues = useRef({
    selectedView,
    dayDate,
    weekDate,
    month,
    fromDate,
    toDate,
    selectedLeaveStatus,
    selectedOutOfficeStatus,
  });
  const yearSubmitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const previous = previousFilterValues.current;
    const changed =
      previous.selectedView !== selectedView ||
      previous.dayDate !== dayDate ||
      previous.weekDate !== weekDate ||
      previous.month !== month ||
      previous.fromDate !== fromDate ||
      previous.toDate !== toDate ||
      previous.selectedLeaveStatus !== selectedLeaveStatus ||
      previous.selectedOutOfficeStatus !== selectedOutOfficeStatus;
    previousFilterValues.current = {
      selectedView,
      dayDate,
      weekDate,
      month,
      fromDate,
      toDate,
      selectedLeaveStatus,
      selectedOutOfficeStatus,
    };
    if (changed) formRef.current?.requestSubmit();
  }, [
    selectedView,
    dayDate,
    weekDate,
    month,
    fromDate,
    toDate,
    selectedLeaveStatus,
    selectedOutOfficeStatus,
  ]);

  useEffect(
    () => () => {
      if (yearSubmitTimer.current) clearTimeout(yearSubmitTimer.current);
    },
    [],
  );

  return (
    <form
      ref={formRef}
      action="/"
      method="get"
      onSubmit={() => {
        if (yearSubmitTimer.current) clearTimeout(yearSubmitTimer.current);
        yearSubmitTimer.current = null;
      }}
      className="grid w-full grid-flow-row grid-cols-2 items-end gap-2 sm:grid-cols-3 sm:gap-3 xl:max-w-5xl xl:grid-cols-5"
      aria-label="Lọc kỳ và trạng thái báo cáo trên trang tổng quan"
    >
      <PeriodViewField
        view={selectedView}
        onViewChange={setSelectedView}
        controlClassName={filterControlClassName}
        renderField={renderReportField}
      />

      <PeriodValueField
        view={selectedView}
        ids={{ dayDate: "dashboard-day-date", weekDate: "dashboard-week-date" }}
        dayDate={{ value: dayDate, onChange: setDayDate }}
        weekDate={{ value: weekDate, onChange: setWeekDate }}
        month={{
          value: month,
          onChange: (event) => setMonth(event.target.value),
        }}
        year={{
          value: year,
          onChange: (event) => {
            const nextYear = event.target.value;
            setYear(nextYear);
            if (yearSubmitTimer.current) {
              clearTimeout(yearSubmitTimer.current);
            }
            if (/^\d{4}$/.test(nextYear) && Number(nextYear) >= 1900) {
              yearSubmitTimer.current = setTimeout(
                () => {
                  yearSubmitTimer.current = null;
                  formRef.current?.requestSubmit();
                },
                400,
              );
            }
          },
        }}
        controlClassName={filterControlClassName}
        renderField={renderReportField}
      />

      {selectedView === "range" && (
        <PeriodRangeFields
          ids={{ from: "dashboard-from-date", to: "dashboard-to-date" }}
          range={{ fromDate, toDate }}
          onRangeChange={(range) => {
            setFromDate(range.fromDate);
            setToDate(range.toDate);
          }}
          controlClassName={filterControlClassName}
          renderField={renderReportField}
        />
      )}

      <label className="block min-w-0 text-xs font-bold text-slate-700">
        Nghỉ phép
        <select
          name="leaveStatus"
          value={selectedLeaveStatus}
          onChange={(event) => {
            if (isDashboardLeaveStatus(event.target.value)) {
              setSelectedLeaveStatus(event.target.value);
            }
          }}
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
          value={selectedOutOfficeStatus}
          onChange={(event) => {
            if (isDashboardOutOfficeStatus(event.target.value)) {
              setSelectedOutOfficeStatus(event.target.value);
            }
          }}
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
    </form>
  );
}
