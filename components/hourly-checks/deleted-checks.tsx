"use client";

import { useState } from "react";
import { clockLabel } from "@/lib/hourly-checks/rules";
import CheckDialog, { type SlotCheck } from "./check-dialog";

/** `deletion`: ai xóa, lúc nào. */
export type DeletedSlotCheck = SlotCheck & { deletion: string };

/** Các lần chấm Admin đã xóa trong ngày: không tính công nữa, bấm vào vẫn xem được ảnh để đối chiếu. */
export default function DeletedChecks({ checks }: { checks: DeletedSlotCheck[] }) {
  const [selected, setSelected] = useState<DeletedSlotCheck | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-sm text-slate-600">Đã xóa, không tính công:</p>
      {checks.map((check) => {
        const clock = clockLabel(check.hour, check.minute);
        return (
          <button
            key={check.id}
            type="button"
            onClick={() => setSelected(check)}
            aria-label={`Xem ảnh đã xóa lúc ${clock}`}
            className="min-h-11 min-w-11 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-600 line-through hover:bg-slate-100 mouse:min-h-8"
          >
            {clock}
          </button>
        );
      })}
      {selected && (
        <CheckDialog check={selected} onClose={() => setSelected(null)}>
          <p className="border-t border-slate-200 pt-3 text-sm text-slate-700">{selected.deletion}. Lần chấm này không tính công.</p>
        </CheckDialog>
      )}
    </div>
  );
}
