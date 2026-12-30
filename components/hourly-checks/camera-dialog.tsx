"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, MapPin, RefreshCw, Send, SwitchCamera } from "lucide-react";
import Modal from "@/components/shared/modal";
import Button from "@/components/ui/button";
import { accuracyLabel, isPrecise, type Fix } from "@/lib/hourly-checks/place";
import { captureStamped, coordinateLabel } from "./photo-canvas";
import { hasPicture, useAddress, useCamera, usePlace, type Facing, type PlaceState } from "./use-camera";

type Shot = { blob: Blob; url: string; at: Date; place: Fix | null };

/** Dòng vị trí in trên ảnh. */
function stampPlace(fix: Fix | null) {
  if (!fix) return "Không có GPS";
  if (!isPrecise(fix.accuracy)) return `Vị trí chưa chính xác (sai số ${accuracyLabel(fix.accuracy)})`;
  return `GPS ${coordinateLabel(fix.latitude, fix.longitude)} (±${accuracyLabel(fix.accuracy)})`;
}

function placeMessage(place: PlaceState, address: string | null) {
  if (place.status === "failed") return `${place.message} Vẫn chụp được nhưng ảnh sẽ ghi không có GPS.`;
  if (place.status === "searching") {
    return place.accuracy === null ? "Đang lấy vị trí..." : `Đang dò vị trí chính xác hơn, sai số còn ${accuracyLabel(place.accuracy)}...`;
  }
  // Chưa chính xác thì vẫn tự đo tiếp trong lúc mở máy ảnh, không bắt người chấm làm gì thêm.
  return `${address ?? "Đã có vị trí"}, sai số khoảng ${accuracyLabel(place.fix.accuracy)}`;
}

/** Lệch giữa đồng hồ máy chủ và điện thoại, mili giây; chưa hỏi được thì 0 (máy chủ vẫn kiểm tra lại). */
function useClockOffset() {
  const offset = useRef(0);
  useEffect(() => {
    const askedAt = Date.now();
    fetch("/api/hourly-checks/time", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { now: number } | null) => {
        if (body) offset.current = body.now - (askedAt + Date.now()) / 2;
      })
      .catch(() => undefined);
  }, []);
  return offset;
}

/** Chụp ảnh chấm công, in sẵn giờ máy chủ và vị trí. `onSend` trả về lỗi thì giữ ảnh để gửi lại. */
export default function CameraDialog({
  name,
  onClose,
  onSend,
}: {
  name: string;
  onClose: () => void;
  onSend: (formData: FormData) => Promise<string | null>;
}) {
  const [facing, setFacing] = useState<Facing>("environment");
  const [shot, setShot] = useState<Shot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const camera = useCamera(facing);
  const { place, retry } = usePlace();
  const offset = useClockOffset();
  const fix = place.status === "found" ? place.fix : null;
  const precise = fix !== null && isPrecise(fix.accuracy);
  const { address, loading: addressLoading } = useAddress(precise ? fix : null);
  const waiting = place.status === "searching" || addressLoading;

  const shotUrl = shot?.url;
  useEffect(() => () => {
    if (shotUrl) URL.revokeObjectURL(shotUrl);
  }, [shotUrl]);

  async function capture() {
    const video = camera.videoRef.current;
    if (!video || !hasPicture(video)) return;
    setError(null);
    const at = new Date(Date.now() + offset.current);
    try {
      const blob = await captureStamped(video, { at, name, address, place: stampPlace(fix) });
      setShot({ blob, url: URL.createObjectURL(blob), at, place: fix });
    } catch {
      setError("Không chụp được ảnh. Vui lòng thử lại.");
    }
  }

  async function send() {
    if (!shot) return;
    const formData = new FormData();
    formData.set("source", "CAMERA");
    formData.set("photo", new File([shot.blob], "cham-cong.jpg", { type: "image/jpeg" }));
    formData.set("capturedAt", shot.at.toISOString());
    if (shot.place) {
      formData.set("latitude", String(shot.place.latitude));
      formData.set("longitude", String(shot.place.longitude));
      formData.set("accuracy", String(shot.place.accuracy));
    }
    setSending(true);
    setError(null);
    const failure = await onSend(formData);
    setSending(false);
    if (failure) setError(failure);
  }

  return (
    <Modal open onClose={() => !sending && onClose()} title="Chụp ảnh chấm công" closeOnBackdrop={false} overlayClassName="p-2" bodyClassName="space-y-3 px-3 py-3 sm:px-5">
      <div className="relative flex min-h-48 items-center justify-center overflow-hidden rounded-xl bg-slate-900">
        <video
          ref={camera.videoRef}
          playsInline
          muted
          autoPlay
          aria-label="Hình từ máy ảnh"
          className={`max-h-[55vh] w-full object-contain ${shot ? "hidden" : ""}`}
        />
        {shot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.url} alt="Ảnh vừa chụp" className="max-h-[55vh] w-full object-contain" />
        )}
        {!shot && !camera.ready && (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">
            {camera.error ?? "Đang mở máy ảnh..."}
          </p>
        )}
      </div>

      {!shot && (
        <div className="flex items-center gap-2 text-sm" role="status">
          <MapPin className={`h-4 w-4 shrink-0 ${precise ? "text-emerald-700" : "text-amber-600"}`} aria-hidden />
          <span className="min-w-0 flex-1 text-slate-700">
            {placeMessage(place, address)}
            {address && <span className="block text-xs text-slate-500">Địa chỉ: © OpenStreetMap</span>}
          </span>
          {place.status === "failed" && (
            <Button size="sm" variant="secondary" onClick={retry}>Lấy lại</Button>
          )}
        </div>
      )}
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-sm text-rose-700">{error}</p>}

      <div className="flex gap-2">
        {shot ? (
          <>
            <Button variant="secondary" icon={RefreshCw} disabled={sending} onClick={() => setShot(null)}>Chụp lại</Button>
            <Button className="flex-1" icon={Send} loading={sending} loadingLabel="Đang gửi..." onClick={send}>Gửi chấm công</Button>
          </>
        ) : (
          <>
            <Button
              variant="secondary"
              icon={SwitchCamera}
              onClick={() => setFacing((value) => (value === "user" ? "environment" : "user"))}
            >
              Đổi máy ảnh
            </Button>
            <Button className="flex-1" icon={Camera} disabled={!camera.ready || waiting} onClick={capture}>
              {waiting ? "Chờ vị trí..." : "Chụp"}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
