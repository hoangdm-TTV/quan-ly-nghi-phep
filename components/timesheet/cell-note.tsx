/** Ghi chú gắn vào ô của Google Sheet, hiện ngay dưới ô. */
export default function CellNote({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <span className="mt-0.5 block w-40 whitespace-pre-line rounded bg-amber-50 px-1.5 py-0.5 text-left font-normal text-amber-900">
      {text}
    </span>
  );
}
