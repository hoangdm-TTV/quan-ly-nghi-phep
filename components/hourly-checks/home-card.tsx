import Link from "next/link";
import { ArrowRight, Camera } from "lucide-react";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { getHourlyChecks, getOwnHourlyMember } from "@/lib/hourly-checks/queries";

/** Lối vào chấm công theo giờ ở trang chủ, chỉ hiện với người phải chấm hôm nay. */
export default async function HourlyCheckCard({ userId }: { userId: string }) {
  const today = getVietnamCurrentDate();
  const member = await getOwnHourlyMember(userId);
  if (!member || member.starts_on > today) return null;
  const checked = (await getHourlyChecks(today, today, userId)).length;
  return (
    <Link
      href="/hourly-check"
      className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 transition-colors hover:border-emerald-300"
    >
      <Camera className="h-6 w-6 shrink-0 text-brand" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">Chấm công theo giờ</span>
        <span className="block text-sm text-emerald-900">Hôm nay đã chấm {checked} lần. Mỗi giờ chụp một ảnh.</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-brand" aria-hidden />
    </Link>
  );
}
