import {
  isDashboardDateView,
  type DashboardDateFilterSelection,
  type DashboardDateView,
} from "@/lib/dashboard/report-filter-options";

type DashboardDateFilterInput = {
  view?: string;
  dayDate?: string;
  weekDate?: string;
  month?: string;
  year?: string;
  from?: string;
  to?: string;
};

function validDate(value?: string): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().slice(0, 10) === value ? value : undefined;
}

function validMonth(value?: string): string | undefined {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return undefined;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  return year >= 1900 && month >= 1 && month <= 12 ? value : undefined;
}

function validYear(value?: string): string | undefined {
  if (!value || !/^\d{4}$/.test(value)) return undefined;
  const year = Number(value);
  return year >= 1900 && year <= 9999 ? value : undefined;
}

export function getVietnamCurrentDate(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

export function getWeekDateRange(anchorDate: string) {
  const monday = new Date(`${anchorDate}T00:00:00.000Z`);
  const dayOffset = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - dayOffset);
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  return {
    fromDate: monday.toISOString().slice(0, 10),
    toDate: sunday.toISOString().slice(0, 10),
  };
}

function getMonthDateRange(monthValue: string) {
  const [year, month] = monthValue.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    fromDate: `${monthValue}-01`,
    toDate: `${monthValue}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function getDashboardDateFilterSelection(
  input: DashboardDateFilterInput = {},
): DashboardDateFilterSelection {
  const today = getVietnamCurrentDate();
  const view: DashboardDateView = isDashboardDateView(input.view)
    ? input.view
    : "all";
  const dayDate = validDate(input.dayDate) || today;
  const weekDate = validDate(input.weekDate) || today;
  const month = validMonth(input.month) || today.slice(0, 7);
  const year = validYear(input.year) || today.slice(0, 4);
  let fromDate: string | undefined;
  let toDate: string | undefined;

  if (view === "day") {
    fromDate = dayDate;
    toDate = dayDate;
  } else if (view === "week") {
    ({ fromDate, toDate } = getWeekDateRange(weekDate));
  } else if (view === "month") {
    ({ fromDate, toDate } = getMonthDateRange(month));
  } else if (view === "year") {
    fromDate = `${year}-01-01`;
    toDate = `${year}-12-31`;
  } else if (view === "range") {
    fromDate = validDate(input.from) || `${today.slice(0, 4)}-01-01`;
    toDate = validDate(input.to) || today;
    if (fromDate > toDate) {
      fromDate = `${today.slice(0, 4)}-01-01`;
      toDate = today;
    }
  }

  return {
    view,
    dayDate,
    weekDate,
    month,
    year,
    fromDate: fromDate || "",
    toDate: toDate || "",
  };
}
