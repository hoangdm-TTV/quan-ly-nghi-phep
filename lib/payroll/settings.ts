import { DILIGENCE_BONUS } from "@/lib/timesheet/diligence";

/** Mức lương chung của một phòng ban, đơn vị đồng. Dùng được cả ở server và client. */
export interface PayrollSettings {
  baseSalary: number;
  /** Phụ cấp trách nhiệm khi đủ công cả tháng. */
  responsibilityAllowance: number;
  travelPerDay: number;
  mealPerDay: number;
  /** Tiền ăn thêm của ngày có tăng ca. */
  overtimeMealPerDay: number;
  /** Mức lương đóng BHXH và công đoàn. */
  insuranceSalary: number;
}

export const PAYROLL_FIELDS: Array<{ name: keyof PayrollSettings; label: string }> = [
  { name: "baseSalary", label: "Lương cơ bản (LCB)" },
  { name: "responsibilityAllowance", label: "PC trách nhiệm khi đủ công" },
  { name: "travelPerDay", label: "Xăng xe mỗi ngày công" },
  { name: "mealPerDay", label: "Tiền ăn mỗi ngày làm" },
  { name: "overtimeMealPerDay", label: "Tiền ăn thêm ngày có tăng ca" },
  { name: "insuranceSalary", label: "Mức lương đóng BHXH" },
];

/** Mức của một chức vụ hoặc một người; khoản null thì theo mức rộng hơn. */
export type PartialSettings = { [Key in keyof PayrollSettings]: PayrollSettings[Key] | null };

export const hasAnyValue = (settings: PartialSettings) => PAYROLL_FIELDS.some(({ name }) => settings[name] !== null);

/** Gộp các mức, mức đứng trước được ưu tiên ở từng khoản: người, chức vụ, phòng. Khoản không mức nào có thì null. */
export function mergeSettings(levels: Array<PartialSettings | null | undefined>): PartialSettings {
  const valueOf = (name: keyof PayrollSettings) =>
    levels.reduce<number | null>((value, level) => value ?? level?.[name] ?? null, null);
  return Object.fromEntries(PAYROLL_FIELDS.map(({ name }) => [name, valueOf(name)])) as unknown as PartialSettings;
}

/** Mức áp dụng cho một người. Null khi còn khoản chưa mức nào có. */
export function resolveSettings(levels: Array<PartialSettings | null | undefined>): PayrollSettings | null {
  const merged = mergeSettings(levels);
  return PAYROLL_FIELDS.every(({ name }) => merged[name] !== null) ? (merged as PayrollSettings) : null;
}

/** Hệ số tính lương của một phòng ban. */
export interface PayrollRates {
  night: number;
  overtime: number;
  nightOvertime: number;
  sunday: number;
  sundayNight: number;
  holiday: number;
  /** 0: chưa có đơn giá, giờ lễ đêm không tính tiền mà báo để xem lại. */
  holidayNight: number;
  /** Phần trăm trên mức lương đóng BHXH. */
  insurancePercent: number;
  unionPercent: number;
  /** Tiền chuyên cần, đơn vị đồng. */
  diligenceBonus: number;
}

/** Theo phiếu lương tháng 10/2026; phiếu không ghi lễ đêm. */
export const DEFAULT_RATES: PayrollRates = {
  night: 1.3, overtime: 1.5, nightOvertime: 1.8, sunday: 2, sundayNight: 2.3, holiday: 3, holidayNight: 0,
  insurancePercent: 10.5, unionPercent: 2, diligenceBonus: DILIGENCE_BONUS,
};

export type RateKind = "factor" | "percent" | "money";
export const RATE_FIELDS: Array<{ name: keyof PayrollRates; label: string; kind: RateKind }> = [
  { name: "overtime", label: "Tăng ca ngày (×)", kind: "factor" },
  { name: "night", label: "Hành chính đêm (×)", kind: "factor" },
  { name: "nightOvertime", label: "Tăng ca đêm (×)", kind: "factor" },
  { name: "sunday", label: "Chủ nhật ngày (×)", kind: "factor" },
  { name: "sundayNight", label: "Chủ nhật đêm (×)", kind: "factor" },
  { name: "holiday", label: "Lễ ngày (×)", kind: "factor" },
  { name: "holidayNight", label: "Lễ đêm (×)", kind: "factor" },
  { name: "insurancePercent", label: "BHXH (%)", kind: "percent" },
  { name: "unionPercent", label: "Công đoàn (%)", kind: "percent" },
  { name: "diligenceBonus", label: "Tiền chuyên cần (đ)", kind: "money" },
];
