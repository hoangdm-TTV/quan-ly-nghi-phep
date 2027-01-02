import type { ReactNode } from "react";
import StatusBadge from "@/components/shared/status-badge";
import Fold from "./fold";
import { formatNumber } from "@/lib/date-time";
import type { PayLine, Payslip } from "@/lib/payroll/calculator";
import type { PayrollPerson } from "@/lib/payroll/queries";
import { weekdayOf } from "@/lib/timesheet/month";

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const SHIFTS = ["HCN", "TCN", "HCĐ", "TCĐ"];

const money = (value: number) => (value ? formatNumber(value, 0) : "–");
const amountOf = (value: number | null) => (value ? formatNumber(value, 2) : "–");

function LineGroup({ title, total, lines }: { title: string; total: number; lines: PayLine[] }) {
  return (
    <tbody className="divide-y divide-slate-100 border-t border-slate-200">
      <tr className="bg-slate-50 font-bold text-slate-900">
        <th scope="rowgroup" className="px-3 py-2 text-left">{title}</th>
        <td colSpan={2} className="hidden sm:table-cell" />
        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{money(total)}</td>
      </tr>
      {lines.map(({ label, rate, quantity, amount }) => (
        <tr key={label} className="text-slate-700">
          <th scope="row" className="px-3 py-1.5 text-left font-normal">
            {label}
            {/* Điện thoại hẹp: đơn giá và số giờ nằm dưới tên khoản. */}
            {rate !== null && quantity !== null && quantity > 0 && (
              <span className="block text-xs tabular-nums text-slate-500 sm:hidden">{money(rate)} × {amountOf(quantity)}</span>
            )}
          </th>
          <td className="hidden whitespace-nowrap px-2 py-1.5 text-right tabular-nums sm:table-cell">{rate === null ? "" : money(rate)}</td>
          <td className="hidden whitespace-nowrap px-2 py-1.5 text-right tabular-nums sm:table-cell">{quantity === null ? "" : amountOf(quantity)}</td>
          <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-slate-900">{money(amount)}</td>
        </tr>
      ))}
    </tbody>
  );
}

function DayTable({ days, month }: Pick<PayrollPerson, "days"> & { month: string }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Công từng ngày</caption>
      <thead className="bg-slate-50 text-xs font-bold text-slate-600">
        <tr>
          <th scope="col" className="px-3 py-2 text-left">Ngày</th>
          {SHIFTS.map((label) => (
            <th key={label} scope="col" className="px-2 py-2 text-right">{label}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {days.map((cells, index) => {
          const weekday = weekdayOf(month, index + 1);
          return (
            <tr key={index} className={weekday === 0 ? "bg-sky-50" : undefined}>
              <th scope="row" className="whitespace-nowrap px-3 py-1 text-left font-semibold text-slate-800">
                {String(index + 1).padStart(2, "0")} <span className="font-normal text-slate-500">{WEEKDAYS[weekday]}</span>
              </th>
              {cells.map((value, shift) => (
                <td key={shift} className="px-2 py-1 text-right tabular-nums text-slate-700">
                  {value.replace(".", ",") || "–"}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function PayslipBody({ person, payslip, month }: { person: PayrollPerson; payslip: Payslip; month: string }) {
  const warnings = [
    person.checkDays.length > 0 && `Chưa cộng công ngày ${person.checkDays.join(", ")}: giờ chấm cần xem lại.`,
    payslip.probationDays > 0 && `Có ${payslip.probationDays} ngày thử việc (TV), đang tính như lương chính thức.`,
    payslip.unpricedHours > 0 &&
      `Có ${formatNumber(payslip.unpricedHours, 2)} giờ lễ đêm chưa tính tiền: nhập hệ số Lễ đêm ở khung Hệ số tính lương.`,
  ].filter((value): value is string => Boolean(value));
  return (
    <>
      {warnings.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {warnings.map((text) => <li key={text}>{text}</li>)}
        </ul>
      )}
      <div className="mt-3 grid items-start gap-4 lg:grid-cols-5">
        <div className="overflow-x-auto rounded-xl border border-slate-200 lg:order-2 lg:col-span-3">
          <table className="w-full text-sm">
            <caption className="sr-only">Các khoản lương</caption>
            <thead className="text-xs font-bold text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2 text-left">Khoản</th>
                <th scope="col" className="hidden px-2 py-2 text-right sm:table-cell">Đơn giá</th>
                <th scope="col" className="hidden px-2 py-2 text-right sm:table-cell">Số giờ/ngày</th>
                <th scope="col" className="px-3 py-2 text-right">Thành tiền</th>
              </tr>
            </thead>
            <LineGroup title="Lương (1)" total={payslip.salaryTotal} lines={payslip.salary} />
            <LineGroup title="Phụ cấp (2)" total={payslip.allowanceTotal} lines={payslip.allowances} />
            <LineGroup title="Khấu trừ (3)" total={payslip.deductionTotal} lines={payslip.deductions} />
            <tfoot className="border-t border-slate-200 font-bold text-slate-900">
              <tr>
                <th scope="row" className="px-3 py-2 text-left">Tổng lương (1)+(2)</th>
                <td colSpan={2} className="hidden sm:table-cell" />
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{money(payslip.gross)}</td>
              </tr>
              <tr className="bg-emerald-50 text-emerald-900">
                <th scope="row" className="px-3 py-2 text-left">Thực lĩnh (1)+(2)-(3)</th>
                <td colSpan={2} className="hidden sm:table-cell" />
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatNumber(payslip.net, 0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <Fold title="Công từng ngày" className="lg:order-1 lg:col-span-2">
          <DayTable days={person.days} month={month} />
        </Fold>
      </div>
    </>
  );
}

/** Phiếu lương một người, bố cục theo phiếu của Kế toán. */
export default function PayslipCard({
  person,
  payslip,
  month,
  level,
  children,
}: {
  person: PayrollPerson;
  /** Null khi chưa đủ mức lương để tính. */
  payslip: Payslip | null;
  month: string;
  /** Mức đang áp dụng cho người này, khi khác mức chung của phòng. */
  level: "personal" | "position" | null;
  /** Form mức lương riêng. */
  children: ReactNode;
}) {
  const workDays = formatNumber(person.totals.workDays, 2);
  return (
    <article className="border-t border-slate-200 p-3 first:border-t-0 sm:p-4">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold text-slate-900">
            {person.name}
            {level && <StatusBadge label={level === "personal" ? "Mức riêng" : "Mức chức vụ"} tone="info" />}
          </h3>
          <p className="text-sm text-slate-500">
            {[person.code, person.position, `${payslip ? `${workDays}/${payslip.standardDays}` : workDays} ngày công`].filter(Boolean).join(" · ")}
          </p>
        </div>
        {payslip ? (
          <p className="sm:text-right">
            <span className="block text-xs font-semibold text-slate-500">Thực lĩnh</span>
            <span className="block text-2xl font-black tabular-nums text-emerald-800">{formatNumber(payslip.net, 0)} đ</span>
          </p>
        ) : (
          <StatusBadge label="Chưa có mức lương" tone="warning" />
        )}
      </header>
      {payslip && <PayslipBody person={person} payslip={payslip} month={month} />}
      <Fold title="Mức lương riêng" className="mt-3">{children}</Fold>
    </article>
  );
}
