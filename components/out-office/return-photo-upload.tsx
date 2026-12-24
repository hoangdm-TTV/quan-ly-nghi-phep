"use client";

import { useEffect, useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, Camera, Loader2, Upload } from "lucide-react";
import {
  confirmReturnByPhotoAction,
  type OutOfficeActionState,
} from "@/lib/out-office/actions";

const MAX_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png"];

function SubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 sm:min-h-0"
    >
      {pending ? (
        <>
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          Đang gửi và đọc giờ trên ảnh...
        </>
      ) : (
        <>
          <Upload className="mr-1.5 h-4 w-4" />
          Gửi ảnh xác nhận đã về
        </>
      )}
    </button>
  );
}

/** Nhân viên tải ảnh Timemark để tự xác nhận đã quay lại (đơn tự hoàn tất). */
export default function ReturnPhotoUpload({ requestId }: { requestId: string }) {
  const initialState: OutOfficeActionState = {};
  const [state, formAction] = useActionState(
    confirmReturnByPhotoAction,
    initialState,
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPreviewUrl(null);
    setClientError(null);
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setClientError("Chỉ nhận ảnh JPEG hoặc PNG.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_SIZE) {
      setClientError("Ảnh vượt quá 5MB.");
      event.target.value = "";
      return;
    }
    setPreviewUrl(URL.createObjectURL(file));
  }

  const error = clientError || state.error;
  const inputId = `return-photo-${requestId}`;

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="requestId" value={requestId} />
      <p className="text-xs text-slate-600">
        Khi đã quay lại công ty, chụp ảnh bằng app Timemark rồi tải lên ngay. Đơn sẽ
        tự hoàn tất; giờ về tính theo giờ chụp ảnh (hệ thống đọc cả giờ Timemark in
        trên ảnh; không đọc được thì theo lúc tải lên). Về sau 18:00 được tính tăng ca.
      </p>
      <label
        htmlFor={inputId}
        className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-emerald-600 hover:text-emerald-700"
      >
        <Camera className="mr-1.5 h-4 w-4" />
        {previewUrl ? "Chọn ảnh khác" : "Chọn ảnh Timemark (JPEG/PNG, ≤5MB)"}
      </label>
      <input
        id={inputId}
        type="file"
        name="photo"
        accept="image/jpeg,image/png"
        onChange={handleChange}
        className="sr-only"
      />
      {previewUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt="Ảnh Timemark đã chọn"
          className="max-h-64 w-full rounded-lg border border-slate-200 object-contain"
        />
      )}
      {error && (
        <div className="flex items-center rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
          <AlertCircle className="mr-1.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {state.success && (
        <p className="text-xs font-medium text-emerald-700">
          Đã gửi ảnh, đơn ra ngoài đã hoàn tất.
        </p>
      )}
      <SubmitButton disabled={!previewUrl} />
    </form>
  );
}
