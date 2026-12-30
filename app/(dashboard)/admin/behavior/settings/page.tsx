import Link from "next/link";
import { redirect } from "next/navigation";
import { BEHAVIOR_PATH } from "@/components/admin/behavior/links";
import SettingsForm from "@/components/admin/behavior/settings-form";
import { canManageHr } from "@/lib/auth/admin-account";
import { requireAuth } from "@/lib/auth/permissions";
import { getAttendanceSections, getBehaviorSettings, getExemptEmployees } from "@/lib/behavior/settings-store";

export const metadata = { title: "Cài đặt đánh giá hành vi" };

export default async function BehaviorSettingsPage() {
  const user = await requireAuth();
  if (!canManageHr(user)) redirect("/");
  const [settings, sections, exempt] = await Promise.all([
    getBehaviorSettings(),
    getAttendanceSections(),
    getExemptEmployees(),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <Link
          href={BEHAVIOR_PATH}
          className="inline-flex min-h-11 items-center text-xs font-semibold text-emerald-800 hover:underline mouse:min-h-0"
        >
          ← Quay lại đánh giá hành vi
        </Link>
        <h1 className="mt-2 text-xl font-black text-slate-900 sm:text-2xl">Cài đặt đánh giá hành vi</h1>
        <p className="mt-1 text-sm text-slate-600">
          Thay đổi áp dụng cho cả các tháng cũ, vì mức được tính lại mỗi lần mở trang.
        </p>
      </header>
      <SettingsForm settings={settings} sections={sections} />
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="font-bold text-slate-900">Người không đối chiếu giờ chấm công ({exempt.length})</h2>
        <p className="mt-1 text-xs text-slate-500">
          Dành cho người có giờ làm riêng. Thêm hoặc bỏ ở trang của từng người.
        </p>
        {exempt.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-x-5">
            {exempt.map(({ id, full_name }) => (
              <li key={id}>
                <Link
                  href={`${BEHAVIOR_PATH}/${id}`}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-emerald-800 hover:underline mouse:min-h-8"
                >
                  {full_name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
