export type LeavePeriod = "MORNING" | "AFTERNOON";
export type LegacyLeaveDayPart = "FULL_DAY" | LeavePeriod;

type HolidayRange = { start_date: string; end_date: string };

export type LeaveMonthRange = {
  month: string;
  startDate: string;
  endDate: string;
};

export function getLeaveMonthRanges(
  startDate: string,
  endDate: string,
): LeaveMonthRange[] {
  if (endDate < startDate) return [];

  const firstDay = new Date(`${startDate.slice(0, 7)}-01T00:00:00.000Z`);
  const lastDay = new Date(`${endDate}T00:00:00.000Z`);
  const months: LeaveMonthRange[] = [];

  while (firstDay <= lastDay) {
    const year = firstDay.getUTCFullYear();
    const monthIndex = firstDay.getUTCMonth();
    const month = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
    const monthEnd = new Date(Date.UTC(year, monthIndex + 1, 0));
    months.push({
      month,
      startDate: `${month}-01`,
      endDate: monthEnd.toISOString().slice(0, 10),
    });
    firstDay.setUTCMonth(monthIndex + 1);
  }

  return months;
}

export function calculateLeaveDuration(
  startDate: string,
  endDate: string,
  startPeriod: LeavePeriod,
  endPeriod: LeavePeriod,
  holidays: HolidayRange[] = [],
): number {
  if (endDate < startDate) return 0;

  let workingDays = 0;
  let startIsWorkingDay = false;
  let endIsWorkingDay = false;
  const current = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);

  while (current <= end) {
    const date = current.toISOString().slice(0, 10);
    const isHoliday = holidays.some(
      (holiday) => date >= holiday.start_date && date <= holiday.end_date,
    );
    const isWorkingDay = current.getUTCDay() !== 0 && !isHoliday;
    if (isWorkingDay) {
      workingDays += 1;
      if (date === startDate) startIsWorkingDay = true;
      if (date === endDate) endIsWorkingDay = true;
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }

  if (workingDays === 0) return 0;

  return (
    workingDays -
    (startIsWorkingDay && startPeriod === "AFTERNOON" ? 0.5 : 0) -
    (endIsWorkingDay && endPeriod === "MORNING" ? 0.5 : 0)
  );
}

export function calculateLeaveDurationsByMonth(
  startDate: string,
  endDate: string,
  startPeriod: LeavePeriod,
  endPeriod: LeavePeriod,
  holidays: HolidayRange[] = [],
): { month: string; durationDays: number }[] {
  return getLeaveMonthRanges(startDate, endDate)
    .map((range) => {
      const periodStart =
        startDate > range.startDate ? startDate : range.startDate;
      const periodEnd = endDate < range.endDate ? endDate : range.endDate;
      return {
        month: range.month,
        durationDays: calculateLeaveDuration(
          periodStart,
          periodEnd,
          periodStart === startDate ? startPeriod : "MORNING",
          periodEnd === endDate ? endPeriod : "AFTERNOON",
          holidays,
        ),
      };
    })
    .filter(({ durationDays }) => durationDays > 0);
}

export function getLegacyLeaveDayPart(
  startDate: string,
  endDate: string,
  startPeriod: LeavePeriod,
  endPeriod: LeavePeriod,
): LegacyLeaveDayPart {
  if (startDate !== endDate) return "FULL_DAY";
  if (startPeriod === "MORNING" && endPeriod === "MORNING") return "MORNING";
  if (startPeriod === "AFTERNOON" && endPeriod === "AFTERNOON")
    return "AFTERNOON";
  return "FULL_DAY";
}

export function formatLeavePeriod(
  startDate: string,
  endDate: string,
  startPeriod: LeavePeriod,
  endPeriod: LeavePeriod,
): string {
  const startLabel = startPeriod === "MORNING" ? "buổi sáng" : "buổi chiều";
  const endLabel = endPeriod === "MORNING" ? "buổi sáng" : "buổi chiều";

  if (startDate === endDate) {
    if (startPeriod === endPeriod) return `Nghỉ ${startLabel}`;
    return "Nghỉ cả ngày";
  }

  if (startPeriod === "MORNING" && endPeriod === "AFTERNOON")
    return "Nghỉ cả ngày trong khoảng";
  if (startPeriod === "MORNING")
    return `Ngày cuối nghỉ ${endLabel}`;
  if (endPeriod === "AFTERNOON")
    return `Ngày đầu nghỉ ${startLabel}`;
  return `Ngày đầu nghỉ ${startLabel}, ngày cuối nghỉ ${endLabel}`;
}
