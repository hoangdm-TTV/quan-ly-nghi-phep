import { formatNumber } from "@/lib/date-time";
import { workGroupOf, type WorkedMonth, type WorkGroup } from "@/lib/timesheet/work-rules";
import { HOUR_TILES, Tile } from "./timesheet-detail";
import TimesheetCalendar from "./timesheet-calendar";

const RULES: Record<WorkGroup, string> = {
  OFFICE:
    "Sáng 07:30–11:40 và chiều 13:15–18:00, có mặt trọn buổi được 4 giờ công; đi muộn, về sớm trừ theo từng nửa giờ. Sau 18:00 tính tăng ca từng nửa giờ, tối đa 1 giờ mỗi ngày.",
  DRIVER:
    "Lái xe: chấm vào chậm nhất 06:00 thì được tính buổi sáng; nghỉ sáng thì chấm vào chậm nhất 17:00 để được tính buổi chiều. Mỗi buổi đủ 4 giờ công, có làm buổi chiều thì thêm 3 giờ tăng ca.",
  SERVICE:
    "Bảo vệ, tạp vụ: 07:30–17:00 là 8 giờ công nhưng phải chấm vào chậm nhất 06:30, mỗi 30 phút trễ trừ 0,5 giờ công. Làm từ sáng tới 19:00 là 3 giờ tăng ca. Tăng ca tính từng giờ, tối đa 3 giờ mỗi ngày.",
};

/** Công tạm tính từ giờ chấm của một người, kèm quy tắc đã dùng và các ngày phải xem lại. */
export default function WorkedMonthSection({
  month,
  section,
  worked,
}: {
  month: string;
  section: string;
  worked: WorkedMonth;
}) {
  const { totals, checkDays, tripDays, personalDays, hourlyDays, days } = worked;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-2.5 pt-4 shadow-xs sm:p-6">
      <h2 className="px-1 text-base font-bold text-slate-900">Công tạm tính từ giờ chấm</h2>
      <p className="mt-1 px-1 text-xs leading-5 text-slate-500">{RULES[workGroupOf(section)]} Giờ làm Chủ nhật là tăng ca riêng của Chủ nhật, cộng riêng, tối đa 8 giờ.</p>
      <dl className="my-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <Tile label="Ngày công" value={totals.workDays} unit="công" strong />
        {HOUR_TILES.filter(({ key }) => totals[key] !== 0).map(({ key, label }) => (
          <Tile key={key} label={label} value={totals[key]} unit="giờ" />
        ))}
      </dl>
      {checkDays.length > 0 && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Chưa tính được ngày {checkDays.join(", ")}: thiếu giờ vào hoặc giờ ra, làm ca qua đêm, giờ chấm không đủ điều kiện tính buổi nào, hoặc ghi nghỉ nhưng có đơn đi việc công.
        </p>
      )}
      {tripDays.length > 0 && (
        <p className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Không trừ công ngày {tripDays.join(", ")} vì có đơn ra ngoài việc công đã duyệt.
        </p>
      )}
      {personalDays.length > 0 && (
        <p className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Đã trừ công ngày {personalDays.join(", ")} vì ra ngoài việc riêng.
        </p>
      )}
      {hourlyDays.length > 0 && (
        <p className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Đã trừ {formatNumber(hourlyDays.reduce((sum, { hours }) => sum + hours, 0), 1)} giờ công vì thiếu lần chấm theo giờ: ngày{" "}
          {hourlyDays.map(({ day, hours }) => `${day} (${formatNumber(hours, 1)} giờ)`).join(", ")}.
        </p>
      )}
      <TimesheetCalendar month={month} days={days} />
    </section>
  );
}
