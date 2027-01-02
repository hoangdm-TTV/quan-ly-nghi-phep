"use client";

import { useActionState } from "react";
import Feedback from "@/components/admin/hr/feedback";
import { keepFormValues } from "@/components/shared/form-error-alert";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { formatNumber } from "@/lib/date-time";
import { savePayrollAction } from "@/lib/payroll/actions";
import { DEFAULT_RATES, PAYROLL_FIELDS, RATE_FIELDS } from "@/lib/payroll/settings";
import { START_MONTH } from "@/lib/payroll/versions";
import { monthLabel } from "@/lib/timesheet/month";

const MONEY_FIELDS = PAYROLL_FIELDS.map(({ name, label }) => ({ name: name as string, label: `${label} (đ)` }));
const KINDS = {
  shared: {
    fields: MONEY_FIELDS,
    note: "Mức này dùng cho người chưa có mức riêng và chức vụ của họ cũng chưa có mức.",
    submit: "Lưu mức lương",
  },
  position: {
    fields: MONEY_FIELDS,
    note: "Ô bỏ trống thì theo mức chung của phòng (số mờ). Xóa hết các ô rồi lưu là quay về mức chung từ tháng đã chọn.",
    submit: "Lưu mức chức vụ",
  },
  personal: {
    fields: MONEY_FIELDS,
    note: "Ô bỏ trống thì theo mức của chức vụ, rồi tới mức chung của phòng (số mờ). Xóa hết các ô rồi lưu là bỏ mức riêng từ tháng đã chọn.",
    submit: "Lưu mức riêng",
  },
  rates: {
    fields: RATE_FIELDS.map(({ name, label }) => ({
      name: name as string,
      label: `${label}, mặc định ${formatNumber(DEFAULT_RATES[name], 2)}`,
    })),
    note: "Hệ số nhân với đơn giá giờ hành chính. Lễ đêm để 0 là chưa tính tiền.",
    submit: "Lưu hệ số",
  },
};
const FIELD_CLASS =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm";

export default function PayrollForm({
  kind,
  id,
  position,
  values,
  placeholders,
  months,
  defaultFrom,
}: {
  kind: keyof typeof KINDS;
  /** Id phòng ban, hoặc id tài khoản với mức riêng. */
  id: string;
  /** Khóa chức vụ, chỉ dùng với mức của chức vụ. */
  position?: string;
  /** Số đang áp dụng cho tháng đang xem. */
  values: Record<string, number | null> | null;
  /** Số hiện mờ trong ô trống. */
  placeholders?: Record<string, number | null> | null;
  /** Các tháng chọn được. */
  months: string[];
  /** Tháng áp dụng chọn sẵn. */
  defaultFrom: string;
}) {
  const { fields, note, submit } = KINDS[kind];
  const [state, action] = useActionState(savePayrollAction, {});
  const shown = (value: number | null | undefined) => (value == null ? "" : formatNumber(value, 2));
  return (
    <form
      // key: các ô không điều khiển, dựng lại khi số đã lưu thay đổi.
      key={JSON.stringify([values, defaultFrom])}
      ref={keepFormValues}
      action={action}
      className="p-4"
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      {position && <input type="hidden" name="position" value={position} />}
      <div className="space-y-4">
        <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(({ name, label }) => (
            <div key={name}>
              <label htmlFor={`${kind}-${id}-${name}`} className="mb-1 block text-xs font-semibold text-slate-700">
                {label}
              </label>
              <input
                id={`${kind}-${id}-${name}`}
                name={name}
                inputMode={kind === "rates" ? "decimal" : "numeric"}
                autoComplete="off"
                required={kind === "shared" || kind === "rates"}
                defaultValue={shown(values?.[name])}
                placeholder={shown(placeholders?.[name])}
                className={`${FIELD_CLASS} tabular-nums placeholder:text-slate-400`}
              />
            </div>
          ))}
        </div>
        <div className="sm:max-w-xs">
          <label htmlFor={`${kind}-${id}-from`} className="mb-1 block text-xs font-semibold text-slate-700">
            Áp dụng từ tháng
          </label>
          <select id={`${kind}-${id}-from`} name="from" defaultValue={defaultFrom} className={FIELD_CLASS}>
            <option value={START_MONTH}>Từ đầu (cả các tháng cũ)</option>
            {months.map((month) => (
              <option key={month} value={month}>{monthLabel(month)}</option>
            ))}
          </select>
        </div>
        <p className="text-sm text-slate-600">
          {note} Các tháng trước tháng đã chọn không đổi; tháng đã có bản riêng về sau thì vẫn theo bản đó.
        </p>
        <div>
          <PendingSubmitButton className="w-full sm:w-auto">{submit}</PendingSubmitButton>
          <Feedback state={state} />
        </div>
      </div>
    </form>
  );
}
