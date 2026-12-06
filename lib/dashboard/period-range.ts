export type PeriodDateRange = { fromDate: string; toDate: string };

// Keep the range valid: moving one end past the other drags the other end along.
export function withRangeFromDate(
  range: PeriodDateRange,
  nextFromDate: string,
): PeriodDateRange {
  return {
    fromDate: nextFromDate,
    toDate:
      nextFromDate && nextFromDate > range.toDate ? nextFromDate : range.toDate,
  };
}

export function withRangeToDate(
  range: PeriodDateRange,
  nextToDate: string,
): PeriodDateRange {
  return {
    fromDate:
      nextToDate && nextToDate < range.fromDate ? nextToDate : range.fromDate,
    toDate: nextToDate,
  };
}
