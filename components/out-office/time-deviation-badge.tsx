import { describeDeviation, type DeviationTone } from "@/lib/out-office/time-deviation";

const TONE_CLASS: Record<DeviationTone, string> = {
  late: "bg-rose-50 text-rose-700 border-rose-200",
  early: "bg-amber-50 text-amber-800 border-amber-200",
  "on-time": "bg-emerald-50 text-emerald-800 border-emerald-200",
};

/** Nhãn nhắc nhở lệch lịch đăng ký (ra/về trễ, sớm, đúng giờ). Không hiện gì nếu chưa có số liệu. */
export default function TimeDeviationBadge({
  prefix,
  minutes,
}: {
  prefix: "Ra" | "Về";
  minutes: number | null | undefined;
}) {
  const label = describeDeviation(prefix, minutes);
  if (!label) return null;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${TONE_CLASS[label.tone]}`}
    >
      {label.text}
    </span>
  );
}
