import { formatNumber } from "@/lib/date-time";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";

/** "25 phút", "3 giờ 10 phút", "2,5 ngày". */
export function formatWait(hours: number): string {
  return hours < 24 ? formatMinutesVN(hours * 60) : `${formatNumber(hours / 24)} ngày`;
}
