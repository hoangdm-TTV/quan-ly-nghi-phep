import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/permissions";
import { canManageHr } from "@/lib/auth/admin-account";
import { getUsageStats, purgeOldUsageEvents, type UsageStat } from "@/lib/usage/store";
import type { UsageDevice, UsageForm } from "@/lib/usage/events";
import EmptyState from "@/components/shared/empty-state";

export const metadata = { title: "Số liệu sử dụng" };

const PERIODS = [7, 14, 30, 90];
const DEFAULT_PERIOD = 14;

const FORM_LABELS: Record<UsageForm, string> = {
  LEAVE: "Đơn nghỉ phép",
  OUT_OFFICE: "Ra ngoài / Đi muộn / Về sớm",
};
const DEVICE_LABELS: Record<UsageDevice, string> = {
  IPHONE_APP: "iPhone (đã cài ra màn hình chính)",
  IPHONE_WEB: "iPhone (trình duyệt)",
  ANDROID_APP: "Android (đã cài ra màn hình chính)",
  ANDROID_WEB: "Android (trình duyệt)",
  COMPUTER: "Máy tính",
};

function formatDuration(seconds: number | null) {
  if (seconds === null) return "–";
  const total = Math.round(seconds);
  return total < 60 ? `${total} giây` : `${Math.floor(total / 60)} phút ${total % 60} giây`;
}

function StatCard({ stat }: { stat: UsageStat }) {
  const metrics = [
    ["Mở form", stat.opened],
    ["Gửi được", stat.submitted],
    ["Bị từ chối do sai điều kiện", stat.rejected],
    ["Lỗi mạng / máy chủ", stat.failed],
    ["Thời gian điền (trung vị)", formatDuration(stat.medianSeconds)],
  ] as const;
  return (
    <li className="p-4 sm:p-5">
      <h3 className="font-semibold text-slate-900">{DEVICE_LABELS[stat.device]}</h3>
      <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {metrics.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="text-lg font-bold tabular-nums text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

export default async function UsagePage(props: { searchParams?: Promise<{ days?: string }> }) {
  const user = await requireAuth();
  if (!canManageHr(user)) redirect("/");
  const requested = Number((await props.searchParams)?.days);
  const days = PERIODS.includes(requested) ? requested : DEFAULT_PERIOD;

  let stats: UsageStat[] | null;
  try {
    await purgeOldUsageEvents();
    stats = await getUsageStats(days);
  } catch (error) {
    console.error("[Usage Page Error]", error);
    stats = null;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Số liệu sử dụng</h1>
        <p className="text-sm text-slate-600">
          Người dùng tạo đơn bằng máy gì và có gửi được không. Số liệu ẩn danh: không lưu tên, IP,
          nội dung đơn hay giờ gửi; tự xoá sau 180 ngày.
        </p>
        <nav aria-label="Kỳ thống kê" className="flex w-fit rounded-xl border border-slate-200 bg-slate-50 p-1">
          {PERIODS.map((period) => (
            <Link
              key={period}
              href={`/admin/usage?days=${period}`}
              aria-current={period === days ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium mouse:min-h-9 ${period === days ? "bg-white text-emerald-800 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
            >
              {period} ngày
            </Link>
          ))}
        </nav>
      </header>

      {stats === null ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          Chưa đọc được số liệu. Hãy chạy <code>npm run migrate</code> (migration 026) rồi tải lại trang.
        </div>
      ) : stats.length === 0 ? (
        <EmptyState title="Chưa có số liệu trong kỳ này" />
      ) : (
        (Object.keys(FORM_LABELS) as UsageForm[]).map((form) => {
          const rows = stats.filter((stat) => stat.form === form);
          if (rows.length === 0) return null;
          return (
            <section key={form} className="rounded-2xl border border-slate-200 bg-white shadow-xs">
              <h2 className="border-b border-slate-100 p-4 font-bold text-slate-900 sm:px-5">
                {FORM_LABELS[form]}
              </h2>
              <ul className="divide-y divide-slate-100">
                {rows.map((stat) => (
                  <StatCard key={stat.device} stat={stat} />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
