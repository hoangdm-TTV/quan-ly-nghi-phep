"use client";

import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import DateInput from "@/components/shared/date-input";
import EmployeeCombobox from "@/components/shared/employee-combobox";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import {
  importHourlyMembersAction, moveHourlyMemberAction, removeHourlyMemberAction, rescheduleHourlyMembersAction, saveHourlyMemberAction,
} from "@/lib/hourly-checks/actions";
import { HOURLY_GROUPS, hourLabel, type HourlyGroup } from "@/lib/hourly-checks/rules";

const fieldClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm";
const labelClass = "mb-1 block text-xs font-semibold text-slate-700";
const DAY_HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const GROUPS = Object.entries(HOURLY_GROUPS) as Array<[HourlyGroup, (typeof HOURLY_GROUPS)[HourlyGroup]]>;

function StartDate({ id, label = "Áp dụng từ ngày", defaultDate }: { id: string; label?: string } & DateProps) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <DateInput id={id} name="startsOn" key={defaultDate} defaultValue={defaultDate} required className={fieldClass} />
    </div>
  );
}

type DateProps = { defaultDate: string };

/** Chọn giờ phải chấm và có tự trừ công không. */
function HoursFields({ hours, autoDeduct }: { hours: number[]; autoDeduct: boolean }) {
  return (
    <>
      <fieldset>
        <legend className={labelClass}>Các giờ phải chấm</legend>
        <div className="grid grid-cols-4 gap-1.5 min-[420px]:grid-cols-6 sm:grid-cols-8 lg:grid-cols-12">
          {DAY_HOURS.map((hour) => (
            <label key={hour} className="relative flex min-h-11 cursor-pointer items-center justify-center text-sm font-semibold text-slate-600 mouse:min-h-9">
              <input type="checkbox" name="hours" value={hour} defaultChecked={hours.includes(hour)} className="peer z-10 mr-1 h-4 w-4 accent-emerald-700" />
              {/* Khung đổi màu theo ô chọn; không dùng has-[] vì iOS < 15.4 chưa hỗ trợ. */}
              <span aria-hidden className="absolute inset-0 rounded-lg border border-slate-200 peer-checked:border-emerald-600 peer-checked:bg-emerald-50" />
              <span className="relative peer-checked:text-emerald-900">{hourLabel(hour)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-800 mouse:min-h-8">
        <input type="checkbox" name="autoDeduct" defaultChecked={autoDeduct} className="h-5 w-5 shrink-0 accent-emerald-700" />
        Tự trừ 1 giờ công cho mỗi giờ thiếu. Bỏ dấu thì chỉ báo thiếu, Admin xem rồi nhập số giờ trừ.
      </label>
    </>
  );
}

/** Đổi ngày bắt đầu cho mọi người chưa bắt đầu chấm. */
export function RescheduleForm({ count, ...dates }: DateProps & { count: number }) {
  const [state, action] = useActionState(rescheduleHourlyMembersAction, {});
  return (
    <form action={action}>
      <div className="grid gap-3 sm:grid-cols-[14rem_auto] sm:items-end sm:justify-start">
        <StartDate id="hourly-reschedule-start" {...dates} />
        <PendingSubmitButton>Đổi ngày cho {count} người</PendingSubmitButton>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function ImportMembersForm(dates: DateProps) {
  const [state, action] = useActionState(importHourlyMembersAction, {});
  return (
    <form action={action}>
      <div className="grid gap-3 sm:grid-cols-[14rem_auto] sm:items-end sm:justify-start">
        <StartDate id="hourly-import-start" {...dates} />
        <PendingSubmitButton variant="secondary" pendingLabel="Đang thêm...">Thêm những người trong Google Sheet</PendingSubmitButton>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function AddMemberForm({ employees, ...dates }: DateProps & { employees: Array<{ id: string; full_name: string }> }) {
  const [state, action] = useActionState(saveHourlyMemberAction, {});
  const [userId, setUserId] = useState("");
  const [group, setGroup] = useState<HourlyGroup>("SECURITY");
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="hourly-member" className={labelClass}>Nhân viên</label>
          <EmployeeCombobox id="hourly-member" name="userId" users={employees} value={userId} onChange={setUserId} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="hourly-group" className={labelClass}>Giờ chấm theo mẫu</label>
          <select id="hourly-group" value={group} onChange={(event) => setGroup(event.target.value as HourlyGroup)} className={fieldClass}>
            {GROUPS.map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <StartDate id="hourly-start" {...dates} />
      </div>
      <HoursFields key={group} {...HOURLY_GROUPS[group]} />
      <PendingSubmitButton icon={UserPlus}>Thêm vào danh sách</PendingSubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function EditMemberForm({
  userId,
  startsOn,
  hours,
  autoDeduct,
  ...dates
}: DateProps & { userId: string; startsOn: string; hours: number[]; autoDeduct: boolean }) {
  const [moveState, moveAction] = useActionState(moveHourlyMemberAction, {});
  const [state, action] = useActionState(saveHourlyMemberAction, {});
  const [removeState, removeAction] = useActionState(removeHourlyMemberAction, {});
  return (
    <div className="space-y-4">
      <form action={moveAction}>
        <input type="hidden" name="userId" value={userId} />
        <div className="grid gap-3 sm:grid-cols-[14rem_auto] sm:items-end sm:justify-start">
          <StartDate id={`hourly-move-${userId}`} label="Ngày bắt đầu chấm" defaultDate={startsOn} />
          <PendingSubmitButton>Đổi ngày bắt đầu</PendingSubmitButton>
        </div>
        <Feedback state={moveState} />
      </form>
      <form key={`${hours} ${autoDeduct}`} action={action} className="space-y-4 border-t border-slate-100 pt-4">
        <input type="hidden" name="userId" value={userId} />
        <HoursFields hours={hours} autoDeduct={autoDeduct} />
        <div className="grid gap-3 sm:grid-cols-[14rem_auto] sm:items-end sm:justify-start">
          <StartDate id={`hourly-start-${userId}`} label="Giờ chấm mới áp dụng từ ngày" {...dates} />
          <PendingSubmitButton>Lưu giờ chấm</PendingSubmitButton>
        </div>
        <Feedback state={state} />
      </form>
      <form action={removeAction}>
        <input type="hidden" name="userId" value={userId} />
        <ConfirmSubmitButton
          variant="secondary"
          title="Bỏ khỏi danh sách chấm công theo giờ?"
          message="Áp dụng từ hôm nay. Ảnh và công của các ngày trước vẫn giữ nguyên."
          confirmLabel="Bỏ khỏi danh sách"
        >
          Bỏ khỏi danh sách
        </ConfirmSubmitButton>
        <Feedback state={removeState} />
      </form>
    </div>
  );
}
