"use client";

import { useActionState, type ReactNode } from "react";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import { keepFormValues } from "@/components/shared/form-error-alert";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { resetBehaviorSettingsAction, saveBehaviorSettingsAction } from "@/lib/behavior/actions";
import { sectionKey, type BehaviorSettings } from "@/lib/behavior/settings";
import { SCORED_SIGNALS, SIGNAL_LABELS } from "@/lib/behavior/signals";

const fieldClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm";

function Card({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <legend className="float-left font-bold text-slate-900">{title}</legend>
      <p className="clear-both pt-1 text-xs text-slate-500">{note}</p>
      <div className="mt-3">{children}</div>
    </fieldset>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-700">{label}</label>
      {children}
    </div>
  );
}

function NumberField(props: { name: keyof BehaviorSettings; label: string; value: number; min: number; max: number }) {
  const id = `behavior-${props.name}`;
  return (
    <Field id={id} label={props.label}>
      <input
        id={id}
        name={props.name}
        type="number"
        inputMode="numeric"
        required
        min={props.min}
        max={props.max}
        defaultValue={props.value}
        className={fieldClass}
      />
    </Field>
  );
}

function Checkbox({ name, value, label, checked }: { name: string; value: string; label: string; checked: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-800 mouse:min-h-8">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="h-5 w-5 shrink-0 accent-emerald-700" />
      {label}
    </label>
  );
}

/** `sections`: các bộ phận có trong giờ chấm công. Đánh dấu nghĩa là đang bật. */
export default function SettingsForm({ settings, sections }: { settings: BehaviorSettings; sections: string[] }) {
  const [state, action] = useActionState(saveBehaviorSettingsAction, {});
  const [resetState, resetAction] = useActionState(resetBehaviorSettingsAction, {});
  const excluded = new Set(settings.excludedSections.map(sectionKey));
  const known = new Set(sections.map(sectionKey));

  return (
    <>
      {/* key: các ô không điều khiển, dựng lại khi cài đặt đã lưu thay đổi (vd trở về mặc định). */}
      <form key={JSON.stringify(settings)} ref={keepFormValues} action={action} className="space-y-4">
        {/* Bộ phận đã bỏ đối chiếu nhưng chưa có trong dữ liệu: giữ lại khi lưu. */}
        {settings.excludedSections
          .filter((name) => !known.has(sectionKey(name)))
          .map((name) => (
            <input key={name} type="hidden" name="sections" value={name} />
          ))}
        <Card title="Ngưỡng xếp mức" note="Theo dõi, Cần chú ý: số dấu hiệu trong một tháng. Làm tốt: số tháng liên tiếp không có dấu hiệu.">
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField name="watchThreshold" label="Theo dõi, từ" value={settings.watchThreshold} min={1} max={100} />
            <NumberField name="attentionThreshold" label="Cần chú ý, từ" value={settings.attentionThreshold} min={1} max={100} />
            <NumberField name="praiseMonths" label="Làm tốt, từ (tháng)" value={settings.praiseMonths} min={1} max={12} />
          </div>
        </Card>
        <Card title="Dấu hiệu được tính" note="Bỏ dấu thì loại đó không còn được đếm và không hiện ở đâu trong trang.">
          <div className="grid sm:grid-cols-2">
            {SCORED_SIGNALS.map((kind) => (
              <div key={kind}>
                <input type="hidden" name="signals" value={kind} />
                <Checkbox
                  name="enabledSignals"
                  value={kind}
                  label={SIGNAL_LABELS[kind]}
                  checked={!settings.disabledSignals.includes(kind)}
                />
              </div>
            ))}
          </div>
        </Card>
        <Card
          title="Đối chiếu giờ chấm công"
          note="Vào sau giờ vào hoặc ra trước giờ ra quá số phút cho phép mà không có đơn là một dấu hiệu."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="behavior-startTime" label="Giờ vào">
              <input id="behavior-startTime" name="startTime" type="time" required defaultValue={settings.startTime} className={fieldClass} />
            </Field>
            <Field id="behavior-endTime" label="Giờ ra">
              <input id="behavior-endTime" name="endTime" type="time" required defaultValue={settings.endTime} className={fieldClass} />
            </Field>
            <NumberField name="graceMinutes" label="Cho phép lệch (phút)" value={settings.graceMinutes} min={0} max={120} />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-slate-800">Bộ phận được đối chiếu</h3>
          <p className="text-xs text-slate-500">Bỏ dấu các bộ phận làm theo ca, vì họ không theo giờ ở trên.</p>
          {sections.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600">Chưa có dữ liệu chấm công.</p>
          ) : (
            <div className="mt-1 grid sm:grid-cols-2 lg:grid-cols-3">
              {sections.map((name) => (
                <div key={name}>
                  <input type="hidden" name="sections" value={name} />
                  <Checkbox name="comparedSections" value={name} label={name} checked={!excluded.has(sectionKey(name))} />
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title="Tóm tắt hằng tháng" note="Gửi vào 8 giờ sáng ngày 1, chỉ cho Admin. Thông báo trên màn hình khóa không ghi tên ai.">
          <Checkbox
            name="monthlySummary"
            value="on"
            label="Gửi thông báo ai mới lên mức Cần chú ý và ai đã cải thiện"
            checked={settings.monthlySummary}
          />
        </Card>
        <div>
          <PendingSubmitButton className="w-full sm:w-auto">Lưu cài đặt</PendingSubmitButton>
          <Feedback state={state} />
        </div>
      </form>
      <form action={resetAction}>
        <ConfirmSubmitButton
          variant="ghost"
          title="Trở về cài đặt mặc định?"
          message="Các ngưỡng, dấu hiệu, giờ làm và bộ phận sẽ về như ban đầu. Danh sách người không đối chiếu được giữ nguyên."
          confirmLabel="Trở về mặc định"
        >
          Trở về mặc định
        </ConfirmSubmitButton>
        <Feedback state={resetState} />
      </form>
    </>
  );
}
