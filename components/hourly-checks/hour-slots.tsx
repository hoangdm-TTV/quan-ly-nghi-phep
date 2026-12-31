"use client";

import { useState } from "react";
import { clockLabel, hourLabel, slotStatus, type SlotStatus } from "@/lib/hourly-checks/rules";
import CheckDialog, { type SlotCheck } from "./check-dialog";
import DeleteCheckForm from "./delete-check-form";

const TONES: Record<SlotStatus | "MISSED", string> = {
  ON_TIME: "border-emerald-200 bg-emerald-50 text-emerald-900",
  LATE: "border-amber-300 bg-amber-50 text-amber-950",
  NONE: "border-slate-200 bg-white text-slate-500",
  MISSED: "border-rose-300 bg-rose-50 text-rose-900",
};
const CELL = "flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 py-1 text-center";

/** Các khung giờ trong ngày; giờ đã chấm bấm vào xem được ảnh và vị trí. `missed`: các giờ bị tính là thiếu. `canDelete`: chỉ cho Admin. */
export default function HourSlots({ requiredHours, checks, missed = [], canDelete = false }: {
  requiredHours: number[];
  checks: SlotCheck[];
  missed?: number[];
  canDelete?: boolean;
}) {
  const [selected, setSelected] = useState<SlotCheck | null>(null);
  const byHour = new Map(checks.map((check) => [check.hour, check]));
  const hours = [...new Set([...requiredHours, ...byHour.keys()])].sort((a, b) => a - b);
  return (
    <>
      <ul className="grid grid-cols-4 gap-2 min-[420px]:grid-cols-5 sm:grid-cols-8 lg:grid-cols-10">
        {hours.map((hour) => {
          const check = byHour.get(hour);
          const status = slotStatus(check?.minute);
          const tone = TONES[missed.includes(hour) && !check ? "MISSED" : status];
          const content = (
            <>
              <span className="text-xs font-semibold">{hourLabel(hour)}</span>
              <span className="text-sm font-bold tabular-nums">{check ? clockLabel(hour, check.minute) : "—"}</span>
              {status === "LATE" && <span className="text-[11px] leading-none">muộn</span>}
            </>
          );
          return (
            <li key={hour}>
              {check ? (
                <button type="button" onClick={() => setSelected(check)} aria-label={`Xem ảnh khung giờ ${hourLabel(hour)}`} className={`${CELL} ${tone} w-full hover:brightness-95`}>
                  {content}
                </button>
              ) : (
                <div className={`${CELL} ${tone}`}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {selected && (
        <CheckDialog check={selected} onClose={() => setSelected(null)}>
          {canDelete && (
            <DeleteCheckForm
              id={selected.id}
              takenAt={selected.takenAt}
              clock={clockLabel(selected.hour, selected.minute)}
              onDeleted={() => setSelected(null)}
            />
          )}
        </CheckDialog>
      )}
    </>
  );
}
