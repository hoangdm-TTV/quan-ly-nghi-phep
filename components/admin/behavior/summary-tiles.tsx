import { formatNumber } from "@/lib/date-time";

export type SummaryTile = {
  label: string;
  value: number;
  /** Bỏ trống: số tính tới lúc này, không có kỳ trước để so. */
  previous?: number;
  note?: string;
};

function comparison(value: number, previous: number) {
  const change = value - previous;
  if (change === 0) return { text: `Bằng kỳ trước (${previous})`, className: "text-slate-500" };
  return change > 0
    ? { text: `Tăng ${change} so với kỳ trước`, className: "text-rose-700" }
    : { text: `Giảm ${-change} so với kỳ trước`, className: "text-emerald-700" };
}

export default function SummaryTiles({ tiles }: { tiles: SummaryTile[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {tiles.map(({ label, value, previous, note }) => {
        const change = previous === undefined ? null : comparison(value, previous);
        return (
          <div key={label} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:p-4">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="mt-auto pt-1 text-2xl font-black tabular-nums text-slate-900">{formatNumber(value)}</dd>
            <dd className={`mt-1 text-xs ${change?.className ?? "text-slate-500"}`}>{change?.text ?? note}</dd>
          </div>
        );
      })}
    </dl>
  );
}
