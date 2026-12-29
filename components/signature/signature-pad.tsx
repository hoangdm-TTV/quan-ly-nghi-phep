"use client";

import { PointerEvent, useRef } from "react";
import { Eraser } from "lucide-react";

const CANVAS_WIDTH = 600;
const CANVAS_HEIGHT = 220;

/** Ô vẽ chữ ký bằng ngón tay, bút hoặc chuột; trả về ảnh PNG nền trong suốt. */
export default function SignaturePad({
  onChange,
}: {
  onChange: (dataUrl: string | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);

  function getPoint(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * canvas.width) / rect.width,
      y: ((event.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { x, y } = getPoint(event);
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#12296b";
    context.beginPath();
    context.moveTo(x, y);
    drawingRef.current = true;
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    event.preventDefault();
    const { x, y } = getPoint(event);
    context.lineTo(x, y);
    context.stroke();
    hasInkRef.current = true;
  }

  function handlePointerEnd(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (hasInkRef.current) {
      onChange(event.currentTarget.toDataURL("image/png"));
    }
  }

  function clear() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    hasInkRef.current = false;
    drawingRef.current = false;
    onChange(null);
  }

  return (
    <div className="space-y-1.5">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        aria-label="Ô ký tên"
        className="block w-full max-w-md cursor-crosshair touch-none rounded-xl border-2 border-dashed border-slate-300 bg-white"
        style={{ aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}` }}
      />
      <button
        type="button"
        onClick={clear}
        className="inline-flex min-h-11 items-center text-xs font-semibold text-slate-600 hover:text-slate-900 mouse:min-h-0"
      >
        <Eraser className="mr-1.5 h-3.5 w-3.5" />
        Xoá, ký lại
      </button>
    </div>
  );
}
