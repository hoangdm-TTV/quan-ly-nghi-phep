"use client";

import { useEffect, useRef, useState } from "react";
import type {
  DashboardLeaveStatus,
  DashboardOutOfficeStatus,
} from "@/lib/dashboard/queries";
import {
  dashboardDateViewOptions,
  isDashboardDateView,
  isDashboardLeaveStatus,
  isDashboardOutOfficeStatus,
  leaveReportStatusOptions,
  outOfficeReportStatusOptions,
  type DashboardDateView,
} from "@/lib/dashboard/report-filter-options";
import type { AbsenceTrendGrouping } from "@/lib/dashboard/queries";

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
  groupBy,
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
  groupBy: AbsenceTrendGrouping;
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
      className="grid w-full grid-cols-2 items-end gap-3 sm:grid-cols-3 xl:max-w-5xl xl:grid-cols-5"
      aria-label="Lọc kỳ và trạng thái báo cáo trên trang tổng quan"
    >
      <label className="block min-w-0 text-xs font-bold text-slate-700">
        Kiểu xem
        <select
          name="view"
          value={selectedView}
          onChange={(event) => {
            if (isDashboardDateView(event.target.value)) {
              setSelectedView(event.target.value);
            }
          }}
          className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
        >
          {dashboardDateViewOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {selectedView === "day" && (
        <label className="block min-w-0 text-xs font-bold text-slate-700">
          Ngày
          <input
            type="date"
            name="dayDate"
            value={dayDate}
            onChange={(event) => setDayDate(event.target.value)}
            className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          />
        </label>
      )}

      {selectedView === "week" && (
        <label className="block min-w-0 text-xs font-bold text-slate-700">
          Ngày trong tuần
          <input
            type="date"
            name="weekDate"
            value={weekDate}
            onChange={(event) => setWeekDate(event.target.value)}
            className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          />
        </label>
      )}

      {selectedView === "month" && (
        <label className="block min-w-0 text-xs font-bold text-slate-700">
          Tháng
          <input
            type="month"
            name="month"
            min="1900-01"
            max="9999-12"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          />
        </label>
      )}

      {selectedView === "year" && (
        <label className="block min-w-0 text-xs font-bold text-slate-700">
          Năm
          <input
            type="number"
            name="year"
            min="1900"
            max="9999"
            step="1"
            value={year}
            onChange={(event) => {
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
            }}
            className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          />
        </label>
      )}

      {selectedView === "range" && (
        <>
          <label className="block min-w-0 text-xs font-bold text-slate-700">
            Từ ngày
            <input
              type="date"
              name="from"
              value={fromDate}
              onChange={(event) => {
                const nextFromDate = event.target.value;
                setFromDate(nextFromDate);
                if (nextFromDate && nextFromDate > toDate) {
                  setToDate(nextFromDate);
                }
              }}
              className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            />
          </label>
          <label className="block min-w-0 text-xs font-bold text-slate-700">
            Đến ngày
            <input
              type="date"
              name="to"
              value={toDate}
              onChange={(event) => {
                const nextToDate = event.target.value;
                setToDate(nextToDate);
                if (nextToDate && nextToDate < fromDate) {
                  setFromDate(nextToDate);
                }
              }}
              className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            />
          </label>
        </>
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
          className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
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
          className="mt-1 block w-full min-w-0 text-sm text-slate-900 px-2.5 py-2 rounded-lg border border-slate-400 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
        >
          {outOfficeReportStatusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <input type="hidden" name="groupBy" value={groupBy} />
    </form>
  );
}
