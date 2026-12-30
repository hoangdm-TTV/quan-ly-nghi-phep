import { ACTIVITY_SECTION_LABELS } from "@/lib/activity/sections";
import { getActivityUsage } from "@/lib/activity/store";
import { formatIsoDateVN } from "@/lib/date-time";

export default async function EmployeeAppUsage(props: { userId: string; fromDate: string; toDate: string }) {
  let text: string;
  try {
    const used = (await getActivityUsage(props.fromDate, props.toDate, props.userId)).users.get(props.userId);
    text = used
      ? `Dùng app ${used.days} ngày trong kỳ, gần nhất ${formatIsoDateVN(used.lastDay)}.` +
        (used.sections.length
          ? ` Hay mở: ${used.sections.map((section) => ACTIVITY_SECTION_LABELS[section]).join(", ")}.`
          : "")
      : "Chưa ghi nhận lần nào.";
  } catch (error) {
    console.error("[Employee App Usage Error]", error);
    text = "Chưa đọc được số liệu (cần chạy migration 027).";
  }
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 className="font-bold text-slate-900">Dùng app</h2>
      <p className="mt-1 text-sm text-slate-700">{text}</p>
      <p className="mt-1 text-xs text-slate-500">Chỉ để tham khảo, không tính vào mức đánh giá.</p>
    </section>
  );
}
