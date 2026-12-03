import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import PrintButton from "@/components/documents/print-button";
import type { RequestSignature } from "@/lib/signatures/server";
import { VIETNAM_TIME_ZONE } from "@/lib/date-time";

const DOTS = ".".repeat(40);

/** Ngày/tháng/năm theo giờ Việt Nam để điền vào dòng "Ngày … tháng … năm …". */
export function vnDateParts(value: string | Date): {
  day: string;
  month: string;
  year: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: VIETNAM_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date(value));
  const pick = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";
  return { day: pick("day"), month: pick("month"), year: pick("year") };
}

/** Khung tờ đơn khổ A4: thanh công cụ chỉ hiện trên màn hình, không in ra giấy. */
export function DocumentSheet({
  backHref,
  statusNote,
  statusTone,
  children,
}: {
  backHref: string;
  statusNote: string;
  statusTone: "ok" | "pending" | "bad";
  children: ReactNode;
}) {
  const toneClass =
    statusTone === "ok"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : statusTone === "bad"
        ? "border-rose-200 bg-rose-50 text-rose-800"
        : "border-amber-200 bg-amber-50 text-amber-800";

  return (
    <div className="min-h-screen px-3 py-4 print:p-0">
      <style>{`@page { size: A4; margin: 15mm; } @media print { body { background: #fff !important; } }`}</style>
      <div className="mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center text-xs font-semibold text-slate-600 hover:text-slate-900 sm:min-h-0"
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Quay lại chi tiết đơn
        </Link>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-bold ${toneClass}`}
          >
            {statusNote}
          </span>
          <PrintButton />
        </div>
      </div>
      <article
        className="mx-auto max-w-[210mm] bg-white px-6 py-8 text-[15px] leading-relaxed text-black shadow-sm sm:px-[20mm] sm:py-[18mm] print:max-w-none print:p-0 print:shadow-none"
        style={{ fontFamily: '"Times New Roman", Times, serif' }}
      >
        {children}
      </article>
    </div>
  );
}

/** Một dòng "Nhãn: giá trị"; thiếu dữ liệu thì để dòng chấm để điền tay. */
export function DocumentLine({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <p className="mt-3 break-words">
      {label} {value?.trim() ? <strong>{value}</strong> : DOTS}
    </p>
  );
}

/** Ô ký: tiêu đề, ảnh chữ ký hoặc chữ "Đã duyệt" (người duyệt không ký), họ tên, thời điểm. */
export function SignatureBlock({
  title,
  signature,
  fallbackName,
  note,
}: {
  title: string;
  signature?: RequestSignature;
  fallbackName?: string;
  note?: ReactNode;
}) {
  const signedAt = signature
    ? new Intl.DateTimeFormat("vi-VN", {
        timeZone: VIETNAM_TIME_ZONE,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(signature.signed_at))
    : null;

  return (
    <div className="min-w-0 flex-1 text-center">
      <p className="font-bold">{title}</p>
      <div className="flex h-24 items-center justify-center">
        {signature && !signature.signature_data ? (
          <span className="rounded border-2 border-emerald-700 px-3 py-1 text-sm font-bold uppercase text-emerald-700">
            Đã duyệt
          </span>
        ) : signature?.signature_data ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={signature.signature_data}
            alt={`Chữ ký của ${signature.signer_name}`}
            className="max-h-24 max-w-full object-contain"
          />
        ) : (
          <span className="text-xs italic text-slate-400 print:hidden">
            (chưa ký)
          </span>
        )}
      </div>
      <p className="font-bold">{signature?.signer_name || fallbackName || ""}</p>
      {signedAt && (
        <p className="text-xs italic">
          {signature?.signature_data ? "Ký điện tử lúc" : "Duyệt lúc"} {signedAt}
        </p>
      )}
      {note}
    </div>
  );
}
