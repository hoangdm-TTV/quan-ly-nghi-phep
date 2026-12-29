"use client";

import { useEffect, useState } from "react";
import { PenLine } from "lucide-react";
import SignaturePad from "@/components/signature/signature-pad";

/**
 * Ô chữ ký trong form: dùng chữ ký mẫu đã lưu nếu có, nếu chưa thì cho ký tại chỗ.
 * Gửi lên server qua input ẩn `signatureData`; để trống nghĩa là dùng chữ ký mẫu.
 */
export default function SignatureField({
  label = "Chữ ký của bạn",
}: {
  label?: string;
}) {
  // undefined: đang tải, null: chưa có chữ ký mẫu
  const [saved, setSaved] = useState<string | null | undefined>(undefined);
  const [redraw, setRedraw] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/profile/signature", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { signature: null }))
      .then((data: { signature: string | null }) => {
        if (!cancelled) setSaved(data.signature || null);
      })
      .catch(() => {
        if (!cancelled) setSaved(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const useSaved = Boolean(saved) && !redraw;

  return (
    <div>
      <p className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-700">
        {label}
      </p>
      <input
        type="hidden"
        name="signatureData"
        value={useSaved ? "" : drawn || ""}
      />

      {saved === undefined && (
        <p className="text-xs text-slate-500">Đang tải chữ ký...</p>
      )}

      {saved !== undefined && useSaved && (
        <div className="space-y-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={saved as string}
            alt="Chữ ký mẫu của bạn"
            className="h-24 w-full max-w-xs rounded-xl border border-slate-200 bg-white object-contain p-1"
          />
          <button
            type="button"
            onClick={() => setRedraw(true)}
            className="inline-flex min-h-11 items-center text-xs font-semibold text-brand hover:underline mouse:min-h-0"
          >
            <PenLine className="mr-1.5 h-3.5 w-3.5" />
            Ký chữ ký khác
          </button>
        </div>
      )}

      {saved !== undefined && !useSaved && (
        <div className="space-y-1">
          <SignaturePad onChange={setDrawn} />
          <p className="text-[11px] text-slate-500">
            Ký bằng ngón tay hoặc chuột. Chữ ký này được lưu làm chữ ký mẫu cho
            các lần sau.
          </p>
          {saved && (
            <button
              type="button"
              onClick={() => {
                setRedraw(false);
                setDrawn(null);
              }}
              className="inline-flex min-h-11 items-center text-xs font-semibold text-slate-600 hover:text-slate-900 mouse:min-h-0"
            >
              Dùng lại chữ ký mẫu
            </button>
          )}
        </div>
      )}
    </div>
  );
}
