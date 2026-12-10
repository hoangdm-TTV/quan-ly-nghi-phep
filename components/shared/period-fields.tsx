import type { InputHTMLAttributes, ReactNode } from "react";
import DateFilterInput from "@/components/date-filter-input";
import {
  dashboardDateViewOptions,
  isDashboardDateView,
  type DashboardDateView,
} from "@/lib/dashboard/report-filter-options";
import {
  withRangeFromDate,
  withRangeToDate,
  type PeriodDateRange,
} from "@/lib/dashboard/period-range";
import WeekSelect, { getWeekFieldLabel } from "@/components/shared/week-select";

// Each form wraps a control in its own label layout, so layout is injected.
export type PeriodFieldRenderer = (field: {
  id?: string;
  label: string;
  control: ReactNode;
}) => ReactNode;

type FieldLayoutProps = {
  controlClassName: string;
  renderField: PeriodFieldRenderer;
};

type DateValueProps = { value: string; onChange: (value: string) => void };

type NativeInputProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange"
>;

export function PeriodViewField({
  id,
  view,
  onViewChange,
  controlClassName,
  renderField,
}: FieldLayoutProps & {
  id?: string;
  view: DashboardDateView;
  onViewChange: (view: DashboardDateView) => void;
}) {
  return (
    <>
      {renderField({
        id,
        label: "Kiểu xem",
        control: (
          <select
            id={id}
            name="view"
            value={view}
            onChange={(event) => {
              if (isDashboardDateView(event.target.value)) {
                onViewChange(event.target.value);
              }
            }}
            className={controlClassName}
          >
            {dashboardDateViewOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ),
      })}
    </>
  );
}

export function PeriodValueField({
  view,
  ids,
  dayDate,
  weekDate,
  month,
  year,
  controlClassName,
  renderField,
}: FieldLayoutProps & {
  view: DashboardDateView;
  ids: { dayDate: string; weekDate: string; month?: string; year?: string };
  dayDate: DateValueProps;
  weekDate: DateValueProps;
  month: NativeInputProps;
  year: NativeInputProps;
}) {
  if (view === "day") {
    return (
      <>
        {renderField({
          id: ids.dayDate,
          label: "Ngày",
          control: (
            <DateFilterInput
              id={ids.dayDate}
              name="dayDate"
              value={dayDate.value}
              onChange={dayDate.onChange}
              className={controlClassName}
            />
          ),
        })}
      </>
    );
  }

  if (view === "week") {
    return (
      <>
        {renderField({
          id: ids.weekDate,
          label: getWeekFieldLabel(weekDate.value),
          control: (
            <WeekSelect
              id={ids.weekDate}
              name="weekDate"
              value={weekDate.value}
              onChange={weekDate.onChange}
              className={controlClassName}
            />
          ),
        })}
      </>
    );
  }

  if (view === "month") {
    return (
      <>
        {renderField({
          id: ids.month,
          label: "Tháng",
          control: (
            <input
              id={ids.month}
              name="month"
              type="month"
              min="1900-01"
              max="9999-12"
              {...month}
              className={controlClassName}
            />
          ),
        })}
      </>
    );
  }

  if (view === "year") {
    return (
      <>
        {renderField({
          id: ids.year,
          label: "Năm",
          control: (
            <input
              id={ids.year}
              name="year"
              type="number"
              min="1900"
              max="9999"
              step="1"
              {...year}
              className={controlClassName}
            />
          ),
        })}
      </>
    );
  }

  return null;
}

export function PeriodRangeFields({
  ids,
  range,
  onRangeChange,
  controlClassName,
  renderField,
}: FieldLayoutProps & {
  ids: { from: string; to: string };
  range: PeriodDateRange;
  onRangeChange: (range: PeriodDateRange) => void;
}) {
  return (
    <>
      {renderField({
        id: ids.from,
        label: "Từ ngày",
        control: (
          <DateFilterInput
            id={ids.from}
            name="from"
            value={range.fromDate}
            onChange={(nextFromDate) =>
              onRangeChange(withRangeFromDate(range, nextFromDate))
            }
            className={controlClassName}
          />
        ),
      })}
      {renderField({
        id: ids.to,
        label: "Đến ngày",
        control: (
          <DateFilterInput
            id={ids.to}
            name="to"
            value={range.toDate}
            onChange={(nextToDate) =>
              onRangeChange(withRangeToDate(range, nextToDate))
            }
            className={controlClassName}
          />
        ),
      })}
    </>
  );
}
