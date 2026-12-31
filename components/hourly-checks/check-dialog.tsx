"use client";

import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import Modal from "@/components/shared/modal";
import { accuracyLabel, isPrecise } from "@/lib/hourly-checks/place";
import { clockLabel } from "@/lib/hourly-checks/rules";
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

const SOURCES: Record<SlotCheck["source"], string> = {
  CAMERA: "Chụp trong ứng dụng, giờ máy chủ",
  EXIF: "Ảnh tải lên, giờ chụp ghi trong tệp ảnh",
  WATERMARK: "Ảnh tải lên, giờ đọc từ chữ in trên ảnh",
};
/** Ảnh tải lên muộn hơn mức này thì nên xem lại. */
const LONG_DELAY_MINUTES = 30;

/** Ảnh, giờ và vị trí của một lần chấm. `children`: phần thêm ở cuối khung, vd. nút xóa của Admin. */
export default function CheckDialog({ check, onClose, children }: {
  check: SlotCheck;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal open onClose={onClose} title={`Chấm lúc ${clockLabel(check.hour, check.minute)}`} bodyClassName="space-y-3">
      {check.hasPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/hourly-checks/${check.id}/photo?v=${Date.parse(check.takenAt)}`} alt="Ảnh chấm công" className="max-h-[55vh] w-full rounded-xl bg-slate-100 object-contain" />
      ) : (
        <p className="rounded-xl bg-slate-100 px-4 py-8 text-center text-sm text-slate-600">
          Ảnh đã tự xóa vì hết hạn giữ. Giờ chấm và vị trí vẫn được giữ.
        </p>
      )}
      <dl className="space-y-1 text-sm text-slate-700">
        <div><dt className="inline font-semibold">Nguồn: </dt><dd className="inline">{SOURCES[check.source]}</dd></div>
        <div>
          <dt className="inline font-semibold">Vị trí: </dt>
          <dd className="inline">
            {check.latitude === null || check.longitude === null ? (
              <span className="text-amber-800">Không có GPS</span>
            ) : (
              <a
                href={`https://www.google.com/maps?q=${check.latitude},${check.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-brand underline"
              >
                {coordinateLabel(check.latitude, check.longitude)}
                <ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden />
              </a>
            )}
            {check.accuracy !== null && `, sai số ${accuracyLabel(check.accuracy)}`}
            {check.accuracy !== null && !isPrecise(check.accuracy) && (
              <span className="block text-amber-800">Vị trí chưa chính xác, người chấm có thể ở cách điểm này tới {accuracyLabel(check.accuracy)}.</span>
            )}
          </dd>
        </div>
        {check.delayMinutes > LONG_DELAY_MINUTES && (
          <div className="text-amber-800">Ảnh được gửi lên sau lúc chụp {check.delayMinutes} phút.</div>
        )}
      </dl>
      {children}
    </Modal>
  );
}
