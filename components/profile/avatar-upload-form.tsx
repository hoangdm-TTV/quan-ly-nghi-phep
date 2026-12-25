"use client";

import { useEffect, useRef, useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Loader2 } from "lucide-react";
import {
  ProfileActionState,
  updateProfileAvatarAction,
} from "@/lib/profile/actions";
import { shrinkAvatarImage } from "./shrink-avatar-image";

function SaveAvatarButton({ processing }: { processing: boolean }) {
  const { pending } = useFormStatus();
  const busy = pending || processing;
  return (
    <button
      type="submit"
      disabled={busy}
      className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#005a3c] px-3.5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#044e3f] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Camera className="h-4 w-4" />
      )}
      {pending
        ? "Đang cập nhật..."
        : processing
          ? "Đang xử lý ảnh..."
          : "Cập nhật ảnh"}
    </button>
  );
}

export default function AvatarUploadForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const [processing, setProcessing] = useState(false);
  const selectionId = useRef(0);
  const [state, formAction] = useActionState<ProfileActionState | null, FormData>(
    updateProfileAvatarAction,
    null,
  );

  useEffect(() => {
    if (!state?.success) return;
    setPreview("");
    setFileName("");
    if (fileRef.current) fileRef.current.value = "";
    window.dispatchEvent(new Event("profile-avatar-updated"));
    router.refresh();
  }, [state, router]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  return (
    <form action={formAction} className="w-full space-y-3 text-left">
      <label
        htmlFor="profile-avatar-file"
        className="block text-xs font-semibold text-slate-700"
      >
        Ảnh đại diện
      </label>
      <input
        ref={fileRef}
        id="profile-avatar-file"
        name="avatarFile"
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        required
        onChange={async (event) => {
          const input = event.currentTarget;
          const original = input.files?.[0];
          const currentSelection = ++selectionId.current;
          setFileName(original?.name || "");
          let file = original;
          if (original) {
            // Thu nhỏ trước khi gửi: ảnh điện thoại vài MB → vài chục KB.
            setProcessing(true);
            const shrunk = await shrinkAvatarImage(original);
            if (currentSelection !== selectionId.current) return;
            setProcessing(false);
            if (shrunk !== original && typeof DataTransfer !== "undefined") {
              try {
                const transfer = new DataTransfer();
                transfer.items.add(shrunk);
                input.files = transfer.files;
                file = shrunk;
              } catch {
                // Trình duyệt không cho gán files: giữ ảnh gốc.
              }
            }
          } else {
            setProcessing(false);
          }
          setPreview((current) => {
            if (current) URL.revokeObjectURL(current);
            return file ? URL.createObjectURL(file) : "";
          });
        }}
        className="sr-only"
      />
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-[#005a3c] transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
        >
          <ImagePlus className="h-4 w-4" />
          Chọn ảnh
        </button>
        <span className="min-w-0 truncate text-xs text-slate-500">
          {fileName || "Chưa chọn ảnh"}
        </span>
      </div>
      <p className="text-[11px] text-slate-500">
        JPEG, PNG hoặc WEBP; tối đa 5 MB. Ảnh được tự thu nhỏ trước khi tải lên.
      </p>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh blob: trong trình duyệt, next/image không tối ưu được
        <img
          src={preview}
          alt="Xem trước ảnh đại diện"
          className="h-20 w-20 rounded-2xl border border-slate-200 object-cover"
        />
      )}
      {state?.error && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p role="status" className="text-xs font-medium text-emerald-700">
          Đã cập nhật ảnh đại diện.
        </p>
      )}
      <SaveAvatarButton processing={processing} />
    </form>
  );
}
