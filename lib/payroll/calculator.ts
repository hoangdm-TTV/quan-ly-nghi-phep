/** Tính phiếu lương theo mẫu của Kế toán (đối chiếu phiếu tháng 10/2026). Không đọc database. */
import { HOLIDAY_SYMBOL, hoursOf, symbolOf } from "@/lib/timesheet/cells";
import { FULL_DAY_HOURS } from "@/lib/timesheet/check";
import { formatNumber } from "@/lib/date-time";
import { hasDiligenceBonus } from "@/lib/timesheet/diligence";
import { weekdayOf } from "@/lib/timesheet/month";
import type { DayCells, TimesheetTotals } from "@/lib/timesheet/types";
import { standardWorkDays } from "@/lib/timesheet/worked-view";
import type { PayrollRates, PayrollSettings } from "./settings";

/** Thực lĩnh làm tròn tới trăm đồng. */
const NET_ROUNDING = 100;
const PROBATION_SYMBOL = "TV";

/** `factor` trống: chính là đơn giá giờ hành chính. */
const HOUR_LINES: Array<{ label: string; key: Exclude<keyof TimesheetTotals, "workDays">; factor?: keyof PayrollRates }> = [
  { label: "Hành chính ngày", key: "dayHours" },
  { label: "Hành chính đêm", key: "nightHours", factor: "night" },
  { label: "Tăng ca ngày", key: "dayOvertime", factor: "overtime" },
  { label: "Tăng ca đêm", key: "nightOvertime", factor: "nightOvertime" },
  { label: "Chủ nhật ngày", key: "sundayDay", factor: "sunday" },
  { label: "Chủ nhật đêm", key: "sundayNight", factor: "sundayNight" },
  { label: "Lễ ngày", key: "holidayDay", factor: "holiday" },
  { label: "Lễ đêm", key: "holidayNight", factor: "holidayNight" },
];

export interface PayLine {
  label: string;
  rate: number | null;
  quantity: number | null;
  amount: number;
}

export interface Payslip {
  standardDays: number;
  salary: PayLine[];
  allowances: PayLine[];
  deductions: PayLine[];
  salaryTotal: number;
  allowanceTotal: number;
  deductionTotal: number;
  gross: number;
  net: number;
  /** Số ngày ghi thử việc: đang tính như lương chính thức. */
  probationDays: number;
  /** Số giờ lễ đêm chưa tính tiền vì hệ số đang là 0. */
  unpricedHours: number;
}

export interface PayrollHours {
  days: DayCells[];
  totals: TimesheetTotals;
  /** Số giờ nghỉ trong tháng, để xét chuyên cần. */
  hoursOff: number;
}

const sumOf = (lines: PayLine[]) => lines.reduce((sum, line) => sum + line.amount, 0);
const countDays = (days: DayCells[], test: (cells: DayCells, day: number) => boolean) =>
  days.filter((cells, index) => test(cells, index + 1)).length;

export function calculatePayslip(
  { days, totals, hoursOff }: PayrollHours,
  settings: PayrollSettings,
  rates: PayrollRates,
  month: string,
): Payslip {
  // Ngày lễ vẫn nằm trong công chuẩn vì được trả riêng ở dòng "Nghỉ lễ hưởng lương".
  const standardDays = standardWorkDays(month, new Set());
  const hourRate = settings.baseSalary / standardDays / FULL_DAY_HOURS;
  const byRate = (label: string, rate: number, quantity: number): PayLine => ({ label, rate, quantity, amount: rate * quantity });

  const holidayHours =
    countDays(days, (cells, day) => symbolOf(cells[0]) === HOLIDAY_SYMBOL && weekdayOf(month, day) !== 0) * FULL_DAY_HOURS;
  const salary = [
    ...HOUR_LINES.map(({ label, key, factor }) => byRate(label, hourRate * (factor ? rates[factor] : 1), totals[key])),
    byRate("Nghỉ lễ hưởng lương", hourRate, holidayHours),
  ];

  const regularDays = (totals.dayHours + totals.nightHours) / FULL_DAY_HOURS;
  const extraDays = (totals.sundayDay + totals.sundayNight + totals.holidayDay + totals.holidayNight) / FULL_DAY_HOURS;
  const mealDays = countDays(days, (cells) => hoursOf(cells[0]) + hoursOf(cells[2]) > 0);
  const overtimeDays = countDays(days, (cells) => hoursOf(cells[1]) + hoursOf(cells[3]) > 0);
  const meals = [
    byRate("Tiền ăn ngày làm", settings.mealPerDay, mealDays),
    byRate("Tiền ăn ngày có tăng ca", settings.overtimeMealPerDay, overtimeDays),
  ];
  const allowances: PayLine[] = [
    { label: "Chuyên cần", rate: rates.diligenceBonus, quantity: null, amount: hasDiligenceBonus(hoursOff) ? rates.diligenceBonus : 0 },
    byRate("Xăng xe", settings.travelPerDay, regularDays + extraDays),
    ...meals,
    byRate("PC trách nhiệm", settings.responsibilityAllowance / standardDays, regularDays),
  ];

  const byPercent = (label: string, percent: number): PayLine => ({
    label: `${label} (${formatNumber(percent, 2)}%)`,
    rate: null,
    quantity: null,
    amount: (settings.insuranceSalary * percent) / 100,
  });
  const deductions: PayLine[] = [
    { label: "Trừ tiền ăn", rate: null, quantity: null, amount: sumOf(meals) },
    byPercent("BHXH", rates.insurancePercent),
    byPercent("Công đoàn", rates.unionPercent),
  ];

  const salaryTotal = sumOf(salary);
  const allowanceTotal = sumOf(allowances);
  const deductionTotal = sumOf(deductions);
  const gross = salaryTotal + allowanceTotal;
  return {
    standardDays,
    salary,
    allowances,
    deductions,
    salaryTotal,
    allowanceTotal,
    deductionTotal,
    gross,
    net: Math.round((gross - deductionTotal) / NET_ROUNDING) * NET_ROUNDING,
    probationDays: countDays(days, (cells) => cells.some((value) => symbolOf(value) === PROBATION_SYMBOL)),
    unpricedHours: rates.holidayNight ? 0 : totals.holidayNight,
  };
}
