import type { BehaviorSettings } from "@/lib/behavior/settings";
import { sectionKey } from "@/lib/behavior/settings";
import { getEmployeeAttendance } from "@/lib/behavior/settings-store";
import { describeWorkHours } from "@/lib/behavior/staff-list";
import { ExemptionForm } from "./note-forms";

/** Người này có đang được đối chiếu giờ chấm công không, và vì sao. */
export default async function EmployeeAttendance({
  userId,
  settings,
}: {
  userId: string;
  settings: BehaviorSettings;
}) {
  const { section, isExempt } = await getEmployeeAttendance(userId);
  const isShiftSection =
    section !== null && settings.excludedSections.some((name) => sectionKey(name) === sectionKey(section));
  const text = isExempt
    ? "Admin đã chọn không đối chiếu giờ chấm công của người này."
    : section === null
      ? "Người này chưa có trong bảng chấm công nào."
      : isShiftSection
        ? `Bộ phận ${section} không đối chiếu giờ chấm công (đổi trong Cài đặt).`
        : `Đang so với giờ làm ${describeWorkHours(settings)}. Nếu người này có giờ làm riêng, hãy bỏ đối chiếu.`;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 className="font-bold text-slate-900">Đối chiếu giờ chấm công</h2>
      <p className="mt-1 text-sm text-slate-700">{text}</p>
      {(isExempt || (section !== null && !isShiftSection)) && <ExemptionForm userId={userId} isExempt={isExempt} />}
    </section>
  );
}
