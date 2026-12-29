"use client";

import { useState } from "react";
import { Camera, FileCode2, Loader2 } from "lucide-react";

type Props = {
  /** id của khối báo cáo cần chụp/xuất. */
  targetId: string;
  /** Tên file không có đuôi, vd `bao-cao-tong-hop-2026-12-01-2026-12-31`. */
  fileName: string;
  /** Tiêu đề tab trình duyệt của file HTML. */
  heading: string;
};

const buttonClass =
  "inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 mouse:min-h-10";

function download(href: string, name: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Gom toàn bộ CSS đang áp dụng (Tailwind đã biên dịch) để file HTML tự hiển thị đúng. */
function collectCss(): string {
  const parts: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        // Bỏ @font-face: đường dẫn font tương đối sẽ hỏng khi mở file ở máy khác.
        if (rule instanceof CSSFontFaceRule) continue;
        parts.push(rule.cssText);
      }
    } catch {
      // Stylesheet khác domain không đọc được: bỏ qua.
    }
  }
  return parts.join("\n");
}

function formatNow() {
  return new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

export default function ReportExportActions({ targetId, fileName, heading }: Props) {
  const [busy, setBusy] = useState<"image" | "html" | null>(null);
  const [error, setError] = useState("");

  const target = () => document.getElementById(targetId);

  const captureImage = async () => {
    const node = target();
    if (!node) return;
    setBusy("image");
    setError("");
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        backgroundColor: "#f8fafc",
        width: node.scrollWidth,
        height: node.scrollHeight,
        filter: (el) => !(el instanceof HTMLElement && el.dataset.exportIgnore !== undefined),
      });
      download(dataUrl, `${fileName}.png`);
    } catch {
      setError("Không chụp được ảnh. Vui lòng thử lại hoặc dùng Xuất HTML.");
    } finally {
      setBusy(null);
    }
  };

  const exportHtml = () => {
    const node = target();
    if (!node) return;
    setBusy("html");
    setError("");
    try {
      const clone = node.cloneNode(true) as HTMLElement;
      clone.querySelectorAll("[data-export-ignore]").forEach((el) => el.remove());
      clone.querySelectorAll("details").forEach((el) => el.setAttribute("open", ""));
      // Người nhận không đăng nhập được hệ thống: đổi link thành chữ thường.
      clone.querySelectorAll("a").forEach((link) => {
        const span = document.createElement("span");
        span.className = link.className;
        span.innerHTML = link.innerHTML;
        link.replaceWith(span);
      });

      const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(heading)}</title>
<style>${collectCss()}</style>
<style>body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}</style>
</head>
<body class="bg-slate-50">
<main class="mx-auto max-w-6xl space-y-4 p-3 sm:p-6">
${clone.innerHTML}
<p class="text-right text-xs text-slate-500">Xuất lúc ${escapeHtml(formatNow())}</p>
</main>
</body>
</html>`;
      const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
      download(url, `${fileName}.html`);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("Không xuất được file HTML. Vui lòng thử lại.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={captureImage} disabled={busy !== null} className={buttonClass}>
          {busy === "image" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          Chụp ảnh
        </button>
        <button type="button" onClick={exportHtml} disabled={busy !== null} className={buttonClass}>
          {busy === "html" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCode2 className="h-4 w-4" />}
          Xuất HTML
        </button>
      </div>
      {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
    </div>
  );
}
