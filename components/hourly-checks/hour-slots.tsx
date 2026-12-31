"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import Modal from "@/components/shared/modal";
import { accuracyLabel, isPrecise } from "@/lib/hourly-checks/place";
import { PHOTO_RETENTION_MONTHS, clockLabel, hourLabel, slotStatus, type SlotStatus } from "@/lib/hourly-checks/rules";
import DeleteCheckForm from "./delete-check-form";
import { coordinateLabel } from "./photo-canvas";

export interface SlotCheck {
  id: string;
  /** Giờ chụp (ISO): đổi khi ảnh được thay bằng ảnh chụp sớm hơn, dù `id` giữ nguyên. */
  takenAt: string;
  hour: number;
  minute: number;
  source: "CAMERA" | "EXIF" | "WATERMARK";
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  /** false: ảnh đã tự xóa vì quá hạn giữ. */
  hasPhoto: boolean;
  /** Gửi lên sau lúc chụp bao nhiêu phút. */
  delayMinutes: number;
}

const TONES: Record<SlotStatus | "MISSED", string> = {
  ON_TIME: "border-emerald-200 bg-emerald-50 text-emerald-900",
  LATE: "border-amber-300 bg-amber-50 text-amber-950",
  NONE: "border-slate-200 bg-white text-slate-500",
  MISSED: "border-rose-300 bg-rose-50 text-rose-900",
};
const SOURCES: Record<SlotCheck["source"], string> = {
  CAMERA: "Chụp trong ứng dụng, giờ máy chủ",
  EXIF: "Ảnh tải lên, giờ chụp ghi trong tệp ảnh",
  WATERMARK: "Ảnh tải lên, giờ đọc từ chữ in trên ảnh",
};
/** Ảnh tải lên muộn hơn mức này thì nên xem lại. */
const LONG_DELAY_MINUTES = 30;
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
        <Modal open onClose={() => setSelected(null)} title={`Chấm lúc ${clockLabel(selected.hour, selected.minute)}`} bodyClassName="space-y-3">
          {selected.hasPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/hourly-checks/${selected.id}/photo?v=${Date.parse(selected.takenAt)}`} alt="Ảnh chấm công" className="max-h-[55vh] w-full rounded-xl bg-slate-100 object-contain" />
          ) : (
            <p className="rounded-xl bg-slate-100 px-4 py-8 text-center text-sm text-slate-600">
              Ảnh đã tự xóa sau {PHOTO_RETENTION_MONTHS} tháng. Giờ chấm và vị trí vẫn được giữ.
            </p>
          )}
          <dl className="space-y-1 text-sm text-slate-700">
            <div><dt className="inline font-semibold">Nguồn: </dt><dd className="inline">{SOURCES[selected.source]}</dd></div>
            <div>
              <dt className="inline font-semibold">Vị trí: </dt>
              <dd className="inline">
                {selected.latitude === null || selected.longitude === null ? (
                  <span className="text-amber-800">Không có GPS</span>
                ) : (
                  <a
                    href={`https://www.google.com/maps?q=${selected.latitude},${selected.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-brand underline"
                  >
                    {coordinateLabel(selected.latitude, selected.longitude)}
                    <ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden />
                  </a>
                )}
                {selected.accuracy !== null && `, sai số ${accuracyLabel(selected.accuracy)}`}
                {selected.accuracy !== null && !isPrecise(selected.accuracy) && (
                  <span className="block text-amber-800">Vị trí chưa chính xác, người chấm có thể ở cách điểm này tới {accuracyLabel(selected.accuracy)}.</span>
                )}
              </dd>
            </div>
            {selected.delayMinutes > LONG_DELAY_MINUTES && (
              <div className="text-amber-800">Ảnh được gửi lên sau lúc chụp {selected.delayMinutes} phút.</div>
            )}
          </dl>
          {canDelete && (
            <DeleteCheckForm
              id={selected.id}
              takenAt={selected.takenAt}
              clock={clockLabel(selected.hour, selected.minute)}
              onDeleted={() => setSelected(null)}
            />
          )}
        </Modal>
      )}
    </>
  );
}
