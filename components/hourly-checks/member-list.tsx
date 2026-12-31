import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import { addDays, formatIsoDateVN } from "@/lib/date-time";
import { getActiveEmployees, getHourlyMemberList } from "@/lib/hourly-checks/queries";
import { hourLabel } from "@/lib/hourly-checks/rules";
import { paginate, type PageRequest } from "@/lib/pagination";
import { AddMemberForm, EditMemberForm, ImportMembersForm, RescheduleForm } from "./member-forms";

const cardClassName = "space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6";

/** Ai phải chấm công theo giờ, những giờ nào, từ ngày nào. */
export default async function HourlyMemberList({ today, page }: { today: string; page: PageRequest }) {
  const [members, employees] = await Promise.all([getHourlyMemberList(), getActiveEmployees()]);
  const dates = { defaultDate: addDays(today, 1) };
  const started = new Set(members.filter((member) => member.starts_on <= today).map((member) => member.user_id));
  const waiting = members.filter((member) => !started.has(member.user_id) && !member.ends_on);
  const { items, controls } = paginate(members, page);
  return (
    <>
      {waiting.length > 0 && (
        <section className={cardClassName}>
          <div>
            <h2 className="font-bold text-slate-900">Đổi ngày áp dụng</h2>
            <p className="mt-1 text-sm text-slate-600">
              Dành cho {waiting.length} người chưa bắt đầu chấm. Chọn hôm nay thì họ chụp được ngay.
            </p>
          </div>
          <RescheduleForm count={waiting.length} defaultDate={waiting[0].starts_on} />
        </section>
      )}
      <section className={cardClassName}>
        <div>
          <h2 className="font-bold text-slate-900">Thêm người</h2>
          <p className="mt-1 text-sm text-slate-600">
            Trước ngày áp dụng, số giờ trừ lấy từ Google Sheet. Từ ngày áp dụng, tính theo ảnh chấm trên ứng dụng.
            Chọn ngày đã qua thì những giờ không có ảnh cũng tính là thiếu, ai bật tự trừ sẽ bị trừ công.
          </p>
        </div>
        <ImportMembersForm {...dates} />
        <details className="border-t border-slate-100 pt-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand mouse:min-h-8">Thêm từng người</summary>
          <div className="pt-2"><AddMemberForm employees={employees} {...dates} /></div>
        </details>
      </section>
      {members.length === 0 ? (
        <EmptyState title="Chưa có ai trong danh sách" />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <ul className="divide-y divide-slate-200">
            {items.map((member) => (
              <li key={`${member.user_id} ${member.ends_on}`} className="p-4 sm:p-5">
                <h3 className="font-bold text-slate-900">{member.full_name}</h3>
                <p className="text-xs text-slate-500">
                  {[
                    member.employee_code,
                    member.position,
                    `Từ ${formatIsoDateVN(member.starts_on)}${member.ends_on ? ` đến ${formatIsoDateVN(member.ends_on)}` : ""}`,
                  ].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  Chấm lúc {member.required_hours.map(hourLabel).join(", ")}. {member.auto_deduct ? "Thiếu thì tự trừ công." : "Thiếu thì chờ Admin xem."}
                </p>
                {!member.has_agreed && member.starts_on <= today && (
                  <p className="mt-1 text-sm text-amber-800">Chưa bấm đồng ý cho dùng ảnh nên chưa chấm được.</p>
                )}
                {!member.ends_on && (
                  <details>
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand mouse:min-h-8">Sửa</summary>
                    <EditMemberForm
                      userId={member.user_id}
                      startsOn={member.starts_on}
                      hours={member.required_hours}
                      autoDeduct={member.auto_deduct}
                      defaultDate={member.starts_on > today ? member.starts_on : dates.defaultDate}
                    />
                  </details>
                )}
              </li>
            ))}
          </ul>
          <PaginationControls basePath="/timesheet/hourly" params={{ view: "members" }} {...controls} />
        </section>
      )}
    </>
  );
}
