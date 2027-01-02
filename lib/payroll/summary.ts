/** Tóm tắt các bản mức lương, hệ số đã lưu thành một dòng chữ. */
import { formatNumber } from "@/lib/date-time";
import { PAYROLL_FIELDS, hasAnyValue, type PartialSettings, type PayrollRates } from "./settings";
import type { Version } from "./versions";

/** Chỉ ghi các khoản có nhập; `blankText` khi để trống hết. */
export const salarySummary = (blankText: string) => (settings: PartialSettings) =>
  hasAnyValue(settings)
    ? PAYROLL_FIELDS.filter(({ name }) => settings[name] !== null)
        .map(({ name, label }) => `${label} ${formatNumber(settings[name] ?? 0)}`)
        .join(", ")
    : blankText;

export const ratesSummary = (rates: PayrollRates) =>
  `Tăng ca ×${formatNumber(rates.overtime, 2)}, Chủ nhật ×${formatNumber(rates.sunday, 2)}, lễ ×${formatNumber(rates.holiday, 2)}, ` +
  `BHXH ${formatNumber(rates.insurancePercent, 2)}%, công đoàn ${formatNumber(rates.unionPercent, 2)}%, chuyên cần ${formatNumber(rates.diligenceBonus)}`;

export const summarize = <T,>(versions: Version<T>[], textOf: (values: T) => string) =>
  versions.map(({ from, values }) => ({ from, summary: textOf(values) }));
