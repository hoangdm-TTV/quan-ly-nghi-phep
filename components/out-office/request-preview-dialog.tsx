"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";
import Modal from "@/components/shared/modal";

type Props = {
  requestId: string;
  employeeName: string;
  hasReturnPhoto: boolean;
  returnDocumentFileName: string | null;
};

type Tab = "form" | "photo";

const tabClassName = (active: boolean) =>
  `rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
    active
      ? "bg-emerald-700 text-white"
      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
  }`;

/** Nút "Xem" mở cửa sổ xem nhanh giấy ra ngoài (theo mẫu) và ảnh Timemark. */
export default function OutOfficeRequestPreview({
  requestId,
  employeeName,
  hasReturnPhoto,
  returnDocumentFileName,
}: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("form");

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setTab("form");
          setOpen(true);
        }}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 mouse:min-h-0 sm:py-1.5"
      >
        <Eye className="h-3.5 w-3.5" />
        Xem
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Đơn ra ngoài · ${employeeName}`}
        size="lg"
        panelClassName="h-[var(--app-vh)] max-h-[var(--app-vh)] max-w-none rounded-none sm:h-[calc(var(--app-vh)*0.9)] sm:max-h-[calc(var(--app-vh)*0.9)] sm:max-w-4xl sm:rounded-2xl"
        overlayClassName="p-0 sm:p-4"
        bodyClassName="flex flex-col gap-3 px-3 py-3 sm:px-5"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {returnDocumentFileName ? (
              <a
                href={`/api/out-office/${requestId}/document`}
                className="text-xs font-semibold text-emerald-800 underline"
              >
                Tải giấy xác nhận: {returnDocumentFileName}
              </a>
            ) : (
              <span />
            )}
            <Link
              href={`/out-office/${requestId}`}
              className="text-sm font-semibold text-emerald-800 hover:underline"
            >
              Mở trang chi tiết →
            </Link>
          </div>
        }
      >
        {hasReturnPhoto && (
          <div className="flex gap-2" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "form"}
              onClick={() => setTab("form")}
              className={tabClassName(tab === "form")}
            >
              Giấy theo mẫu
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "photo"}
              onClick={() => setTab("photo")}
              className={tabClassName(tab === "photo")}
            >
              Ảnh Timemark
            </button>
          </div>
        )}

        {tab === "form" || !hasReturnPhoto ? (
          <iframe
            src={`/out-office/${requestId}/form`}
            title="Giấy ra ngoài theo mẫu"
            className="min-h-0 w-full flex-1 rounded-lg border border-slate-200 bg-slate-50"
          />
        ) : (
          <a
            href={`/api/out-office/${requestId}/return-photo`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-0 flex-1 items-center justify-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/out-office/${requestId}/return-photo`}
              alt="Ảnh Timemark xác nhận đã về"
              className="max-h-full max-w-full rounded-lg border border-slate-200 object-contain"
            />
          </a>
        )}
      </Modal>
    </>
  );
}
