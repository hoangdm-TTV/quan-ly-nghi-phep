"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import { applySectionToPositionAction } from "@/lib/timesheet/actions";
import { monthLabel } from "@/lib/timesheet/month";
import type { PositionGapGroup } from "@/lib/timesheet/position-gaps";
import ActionMessage from "./action-message";

function GapGroup({ group, formAction }: { group: PositionGapGroup; formAction: (formData: FormData) => void }) {
  const { position, section, people } = group;
  const [skipped, setSkipped] = useState<string[]>([]);
  const chosen = people.filter((person) => !skipped.includes(person.user_id));
  const toggle = (id: string, checked: boolean) =>
    setSkipped((current) => (checked ? current.filter((item) => item !== id) : [...current, id]));

  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 text-sm">
        <span className="min-w-0 break-words text-slate-600">
          Ứng dụng: <strong className="text-slate-900">{position || "Chưa có"}</strong>
          <span className="block sm:ml-4 sm:inline">
            Bảng công: <strong className="text-slate-900">{section}</strong>
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950">
          {people.length} người
        </span>
      </summary>
      {/* Ô chọn nằm ngoài form: React đặt lại ô trong form sau khi gửi, người đã bỏ chọn sẽ bị chọn lại. */}
      <ul className="grid gap-x-4 border-t border-slate-100 px-4 py-1 sm:grid-cols-2">
        {people.map((person) => (
          <li key={person.user_id} className="flex items-center">
            <label className="-ml-3 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
              <input
                type="checkbox"
                aria-label={`Chọn ${person.full_name}`}
                checked={!skipped.includes(person.user_id)}
                onChange={(event) => toggle(person.user_id, event.target.checked)}
                className="h-5 w-5 accent-emerald-700"
              />
            </label>
            <Link
              href={`/admin/hr?section=employees&q=${encodeURIComponent(person.employee_code ?? person.full_name)}`}
              prefetch={false}
              className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-2 text-sm font-semibold text-emerald-800 hover:underline"
            >
              {person.full_name}
              <span className="text-xs font-normal text-slate-500">
                {person.employee_code} · {monthLabel(person.month)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="border-t border-slate-100 px-4 py-3">
        {chosen.length === 0 ? (
          <p className="text-sm text-slate-600">Chọn ít nhất một người để đổi Chức vụ.</p>
        ) : (
          <form action={formAction}>
            <input type="hidden" name="position" value={position} />
            <input type="hidden" name="section" value={section} />
            {chosen.map((person) => <input key={person.user_id} type="hidden" name="userId" value={person.user_id} />)}
            <ConfirmSubmitButton
              tone="primary"
              size="md"
              title={`Đổi Chức vụ của ${chosen.length} người?`}
              message={`Chức vụ đổi từ “${position || "Chưa có"}” thành “${section}”, hiện cả trên hồ sơ và đơn in. Vai trò và quyền giữ nguyên.`}
              confirmLabel="Đổi Chức vụ"
              pendingLabel="Đang đổi..."
            >
              Đổi {chosen.length} người thành “{section}”
            </ConfirmSubmitButton>
          </form>
        )}
      </div>
    </details>
  );
}

/** Các nhóm lệch, mỗi nhóm một nút đổi Chức vụ theo Bộ phận. Nhóm sửa xong thì biến mất nên thông báo nằm ngoài. */
export default function PositionGapGroups({ groups }: { groups: PositionGapGroup[] }) {
  const [state, formAction] = useActionState(applySectionToPositionAction, null);
  return (
    <div className="mt-3 space-y-3">
      <ActionMessage state={state} />
      {groups.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
          {groups.map((group) => (
            <li key={`${group.position}|${group.section}`}>
              <GapGroup group={group} formAction={formAction} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
