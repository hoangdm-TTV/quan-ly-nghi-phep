"use client";

import { useActionState } from "react";
import Feedback from "@/components/admin/hr/feedback";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import { deletePayrollAction } from "@/lib/payroll/actions";
import { rangeLabel } from "@/lib/payroll/versions";

/** Các bản đã lưu và khoảng tháng áp dụng, xóa được bản nhập nhầm. */
export default function VersionList({
  kind,
  id,
  position,
  versions,
  current,
}: {
  kind: "shared" | "rates" | "position" | "personal";
  id: string;
  /** Khóa chức vụ, chỉ dùng với mức của chức vụ. */
  position?: string;
  /** Mới nhất trước. `summary`: tóm tắt để nhận ra bản. */
  versions: Array<{ from: string; summary: string }>;
  /** Tháng bắt đầu của bản đang áp dụng cho tháng đang xem. */
  current: string | null;
}) {
  const [state, action] = useActionState(deletePayrollAction, {});
  if (!versions.length && !state.success && !state.error) return null;
  return (
    <div className="border-t border-slate-200 p-4">
      <h3 className="text-xs font-semibold text-slate-700">Các bản đã lưu</h3>
      <ul className="mt-1 divide-y divide-slate-100">
        {versions.map(({ from, summary }, index) => {
          const range = rangeLabel(from, versions[index - 1]?.from ?? null);
          return (
            <li key={from} className="flex items-center justify-between gap-3 py-2 text-sm text-slate-700">
              <span className="min-w-0">
                <span className="block font-semibold text-slate-900">{range}</span>
                <span className="block text-slate-600">
                  {summary}
                  {from === current && " · tháng đang xem dùng bản này"}
                </span>
              </span>
              <form action={action} className="shrink-0">
                <input type="hidden" name="kind" value={kind} />
                <input type="hidden" name="id" value={id} />
                {position && <input type="hidden" name="position" value={position} />}
                <input type="hidden" name="from" value={from} />
                <ConfirmSubmitButton
                  variant="secondary"
                  title={`Xóa bản ${range.toLowerCase()}?`}
                  message="Các tháng đó sẽ tính theo bản liền trước. Không có bản nào trước nữa thì theo mức rộng hơn (chức vụ, phòng) hoặc hệ số mặc định, hoặc chưa tính được lương."
                  confirmLabel="Xóa"
                  pendingLabel="Đang xóa..."
                >
                  Xóa
                </ConfirmSubmitButton>
              </form>
            </li>
          );
        })}
      </ul>
      <Feedback state={state} />
    </div>
  );
}
