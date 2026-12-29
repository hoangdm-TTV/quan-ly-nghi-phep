"use client";

import Form from "next/form";
import Link from "next/link";
import { useRef, useState } from "react";
import DateInput from "@/components/shared/date-input";
import type { ReportGrouping, ReportTab } from "@/lib/reports/types";

const controlClassName =
  "min-h-11 mouse:min-h-10 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand";
const labelClassName = "mb-1.5 block text-xs font-bold text-slate-700";

const groupingOptions: { value: ReportGrouping; label: string }[] = [
  { value: "day", label: "Ngày" },
  { value: "week", label: "Tuần" },
  { value: "month", label: "Tháng" },
];

type Props = {
  tab: ReportTab;
  grouping: ReportGrouping;
  fromDate: string;
  toDate: string;
  departmentId?: string;
  teamId?: string;
  departments: Array<{ id: string; name: string }>;
  teams: Array<{ id: string; name: string; department_id: string | null }>;
  presets: Array<{ label: string; href: string; active: boolean }>;
};

export default function ReportFilterBar(props: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [from, setFrom] = useState(props.fromDate);
  const [to, setTo] = useState(props.toDate);
  const [department, setDepartment] = useState(props.departmentId ?? "");
  const [team, setTeam] = useState(props.teamId ?? "");

  const submit = () => window.setTimeout(() => formRef.current?.requestSubmit(), 0);
  const teams = department
    ? props.teams.filter((item) => item.department_id === department)
    : props.teams;

  return (
    <Form
      ref={formRef}
      action="/reports"
      scroll={false}
      prefetch={false}
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <input type="hidden" name="tab" value={props.tab} />
      <div className="flex flex-wrap gap-2">
        {props.presets.map((preset) => (
          <Link
            key={preset.label}
            href={preset.href}
            scroll={false}
            className={`inline-flex min-h-11 mouse:min-h-0 items-center rounded-full border px-3 py-1.5 text-xs font-semibold sm:text-sm ${
              preset.active
                ? "border-emerald-700 bg-emerald-700 text-white"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {preset.label}
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="col-span-2 lg:col-span-1">
          <span className={labelClassName}>Xem theo</span>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {groupingOptions.map((option) => (
              // Dùng peer-checked thay :has() vì iOS < 15.4 không hỗ trợ :has().
              <label key={option.value} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="grouping"
                  value={option.value}
                  defaultChecked={props.grouping === option.value}
                  onChange={submit}
                  className="peer sr-only"
                />
                <span className="flex min-h-10 mouse:min-h-0 items-center justify-center rounded-lg px-2 py-1.5 text-center text-sm font-semibold text-slate-600 peer-checked:bg-white peer-checked:text-emerald-800 peer-checked:shadow-xs peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600">
                  {option.label}
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className="min-w-0">
          <label htmlFor="report-from" className={labelClassName}>Từ ngày</label>
          <DateInput
            id="report-from"
            name="from"
            value={from}
            max={to}
            onChange={(value) => {
              setFrom(value);
              if (value) submit();
            }}
            className={controlClassName}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="report-to" className={labelClassName}>Đến ngày</label>
          <DateInput
            id="report-to"
            name="to"
            value={to}
            min={from}
            onChange={(value) => {
              setTo(value);
              if (value) submit();
            }}
            className={controlClassName}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="report-department" className={labelClassName}>Phòng ban</label>
          <select
            id="report-department"
            name="departmentId"
            value={department}
            onChange={(event) => {
              setDepartment(event.target.value);
              setTeam("");
              submit();
            }}
            className={controlClassName}
          >
            <option value="">Tất cả</option>
            {props.departments.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="report-team" className={labelClassName}>Team</label>
          <select
            id="report-team"
            name="teamId"
            value={team}
            onChange={(event) => {
              setTeam(event.target.value);
              submit();
            }}
            className={controlClassName}
          >
            <option value="">Tất cả</option>
            {teams.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </div>
      </div>
    </Form>
  );
}
