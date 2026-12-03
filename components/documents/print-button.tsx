"use client";

import { Printer } from "lucide-react";

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-11 items-center rounded-lg bg-[#005a3c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#044e3f] sm:min-h-0"
    >
      <Printer className="mr-1.5 h-4 w-4" />
      In / Lưu PDF
    </button>
  );
}
