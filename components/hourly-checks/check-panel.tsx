"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImageUp } from "lucide-react";
import Button from "@/components/ui/button";
import { submitHourlyCheckAction } from "@/lib/hourly-checks/actions";
import { hourLabel, ON_TIME_MINUTES } from "@/lib/hourly-checks/rules";
import CameraDialog from "./camera-dialog";
import { shrinkPhoto } from "./photo-canvas";

const MAX_SIZE = 5 * 1024 * 1024;
const FAILED = "Chưa gửi được ảnh. Hãy kiểm tra mạng rồi gửi lại.";

const vietnamClock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });

/** Giờ máy chủ, chạy tiếp theo đồng hồ của máy. */
function useServerClock(serverNow: number) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const offset = serverNow - Date.now();
    const tick = () => setNow(Date.now() + offset);
    const timer = window.setInterval(tick, 10_000);
    return () => window.clearInterval(timer);
  }, [serverNow]);
  const [hour, minute] = vietnamClock.format(now).split(":").map(Number);
  return { hour, minute, label: vietnamClock.format(now) };
}

function currentMessage(hour: number, minute: number, requiredHours: number[], checkedHours: number[]) {
  if (checkedHours.includes(hour)) return `Bạn đã chấm khung giờ ${hourLabel(hour)}.`;
  if (requiredHours.includes(hour)) {
    return minute <= ON_TIME_MINUTES
      ? `Khung giờ ${hourLabel(hour)}: hãy chấm trước ${hour}:${ON_TIME_MINUTES + 1}.`
      : `Khung giờ ${hourLabel(hour)} đã quá ${ON_TIME_MINUTES} phút đầu, chấm bây giờ bị tính là muộn.`;
  }
  const next = requiredHours.find((item) => item > hour);
  return next === undefined ? "Hôm nay không còn giờ nào phải chấm." : `Giờ chấm tiếp theo: ${hourLabel(next)}.`;
}

/** Hai cách chấm công theo giờ: chụp trong ứng dụng, hoặc gửi ảnh Timemark đã chụp. */
export default function CheckPanel({
  name,
  requiredHours,
  checkedHours,
  serverNow,
}: {
  name: string;
  requiredHours: number[];
  checkedHours: number[];
  serverNow: number;
}) {
  const clock = useServerClock(serverNow);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ success?: string; error?: string }>({});
  const fileRef = useRef<HTMLInputElement>(null);

  /** Trả về lỗi để nơi gọi giữ ảnh lại; thành công thì null. */
  async function submit(formData: FormData): Promise<string | null> {
    try {
      const result = await submitHourlyCheckAction(formData);
      if (result.error) return result.error;
      setMessage({ success: result.success });
      setCameraOpen(false);
      return null;
    } catch {
      return FAILED;
    }
  }

  async function upload(file: File) {
    setMessage({});
    if (file.size > MAX_SIZE) return setMessage({ error: "Ảnh vượt quá 5MB. Hãy bấm Chụp ảnh trong ứng dụng." });
    setUploading(true);
    const formData = new FormData();
    formData.set("source", "UPLOAD");
    formData.set("photo", file);
    const thumbnail = await shrinkPhoto(file);
    if (thumbnail) formData.set("thumbnail", new File([thumbnail], "nho.jpg", { type: "image/jpeg" }));
    const error = await submit(formData);
    if (error) setMessage({ error });
    setUploading(false);
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <div>
        <p className="text-3xl font-bold tabular-nums text-slate-900">{clock.label}</p>
        <p className="mt-1 text-sm text-slate-700">{currentMessage(clock.hour, clock.minute, requiredHours, checkedHours)}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button size="lg" icon={Camera} disabled={uploading} onClick={() => { setMessage({}); setCameraOpen(true); }}>
          Chụp ảnh chấm công
        </Button>
        <Button
          size="lg"
          variant="secondary"
          icon={ImageUp}
          loading={uploading}
          loadingLabel="Đang đọc giờ trên ảnh..."
          onClick={() => fileRef.current?.click()}
        >
          Gửi ảnh Timemark
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png"
          aria-label="Chọn ảnh Timemark"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Chọn lại đúng ảnh cũ vẫn phải chạy.
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
      </div>
      {message.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{message.error}</p>}
      {message.success && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{message.success}</p>}
      <p className="text-xs leading-5 text-slate-500">
        Chấm trong {ON_TIME_MINUTES} phút đầu mỗi giờ. Chụp trong ứng dụng thì giờ, tên đường và vị trí được in sẵn lên ảnh. Ảnh Timemark thì hệ thống đọc giờ trên ảnh, nên hãy gửi ảnh gốc.
      </p>
      {cameraOpen && <CameraDialog name={name} onClose={() => setCameraOpen(false)} onSend={submit} />}
    </section>
  );
}
