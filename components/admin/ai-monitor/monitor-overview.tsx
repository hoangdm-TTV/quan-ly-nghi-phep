import type { ErrorStat, ModelQuota, ModelStat, MonitorSummary, TopQuestion } from "@/lib/assistant/monitor-queries";
import { formatNumber } from "@/lib/date-time";
import { errorLabel, formatPercent, formatSeconds, speedTone } from "./format";
import EmptyState from "@/components/shared/empty-state";

const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5";

function StatCard({ label, value, hint, tone = "text-slate-900" }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-black ${tone}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function SummaryCards({ summary }: { summary: MonitorSummary }) {
  const rated = summary.thumbsUp + summary.thumbsDown;
  const errorRate = summary.total ? summary.errors / summary.total : 0;
  return (
    <section aria-label="Tổng quan" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard label="Câu hỏi" value={formatNumber(summary.total)} hint={`${formatNumber(summary.users)} người hỏi`} />
      <StatCard
        label="Tỷ lệ lỗi"
        value={formatPercent(summary.errors, summary.total)}
        hint={`${formatNumber(summary.errors)} lỗi · ${formatNumber(summary.fallback)} lần dùng model dự phòng`}
        tone={errorRate > 0.1 ? "text-rose-700" : errorRate > 0.03 ? "text-amber-700" : "text-emerald-700"}
      />
      <StatCard
        label="Thời gian trả lời TB"
        value={formatSeconds(summary.avgTotalMs)}
        hint={`95% câu ≤ ${formatSeconds(summary.p95TotalMs)} · AI ${formatSeconds(summary.avgAiMs)} · dữ liệu ${formatSeconds(summary.avgPrepareMs)}`}
        tone={speedTone(summary.avgTotalMs)}
      />
      <StatCard
        label="Độ chính xác (người dùng chấm)"
        value={formatPercent(summary.thumbsUp, rated)}
        hint={`👍 ${summary.thumbsUp} · 👎 ${summary.thumbsDown} · ${formatPercent(rated, summary.ok)} câu được chấm`}
        tone={rated && summary.thumbsDown / rated > 0.2 ? "text-rose-700" : "text-slate-900"}
      />
    </section>
  );
}

function UsageBar({ used, limit }: { used: number; limit: number | null }) {
  if (!limit) return <span className="text-xs text-slate-500">{formatNumber(used)} / chưa đặt hạn mức</span>;
  const ratio = Math.min(used / limit, 1);
  const color = ratio >= 0.9 ? "bg-rose-500" : ratio >= 0.7 ? "bg-amber-500" : "bg-emerald-600";
  return (
    <div className="min-w-[8rem]">
      <div className="flex justify-between text-xs text-slate-600"><span>{formatNumber(used)} / {formatNumber(limit)}</span><span>{Math.round(ratio * 100)}%</span></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full ${color}`} style={{ width: `${ratio * 100}%` }} /></div>
    </div>
  );
}

export function QuotaPanel({ quotas }: { quotas: ModelQuota[] }) {
  return (
    <section className={card}>
      <h2 className="text-base font-bold text-slate-900">Hạn mức từng model</h2>
      <p className="mt-1 text-xs text-slate-500">
        Tự đếm từ nhật ký (Gemini không trả về số lượt còn lại). Lượt theo ngày tính từ 0h giờ Thái Bình Dương (khoảng 14–15h giờ VN). <a href="/admin/ai-monitor?settings=open#cai-dat-ai" className="font-semibold text-emerald-700 underline">Sửa hạn mức / đổi model</a>
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {quotas.map((quota) => (
          <div key={quota.model} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="break-all text-sm font-semibold text-slate-900">{quota.model}</p>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                {quota.position === 1 ? "Chính" : quota.position ? `Dự phòng ${quota.position - 1}` : "Không còn dùng"}
              </span>
            </div>
            <div className="mt-3 space-y-2">
              <div><p className="mb-0.5 text-[11px] font-medium text-slate-500">Lượt/phút (1 phút gần nhất)</p><UsageBar used={quota.callsLastMinute} limit={quota.limit?.rpm ?? null} /></div>
              <div><p className="mb-0.5 text-[11px] font-medium text-slate-500">Lượt/ngày</p><UsageBar used={quota.callsToday} limit={quota.limit?.rpd ?? null} /></div>
            </div>
            {quota.rateLimitedToday > 0 && <p className="mt-2 text-xs font-medium text-rose-700">Đã bị chặn 429: {quota.rateLimitedToday} lần hôm nay</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

export function ModelTable({ stats }: { stats: ModelStat[] }) {
  return (
    <section className={card}>
      <h2 className="text-base font-bold text-slate-900">Model nào trả lời</h2>
      <p className="mt-1 text-xs text-slate-500">Mỗi lượt gọi model được đếm riêng. Một câu hỏi có thể gọi nhiều model nếu model trước lỗi.</p>
      {stats.length === 0 ? <EmptyState variant="inline" title="Chưa có dữ liệu." className="py-4" /> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-xs text-slate-500"><tr className="border-b border-slate-200">
              <th className="py-2 pr-3 font-medium">Model</th><th className="px-2 font-medium">Lượt gọi</th><th className="px-2 font-medium">Thành công</th>
              <th className="px-2 font-medium">Lỗi (429 / quá tải / chậm / khác)</th><th className="px-2 font-medium">Tốc độ TB · 95%</th><th className="px-2 font-medium">👍 / 👎</th>
            </tr></thead>
            <tbody>
              {stats.map((stat) => (
                <tr key={stat.model} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 pr-3 font-medium text-slate-900">{stat.model}</td>
                  <td className="px-2">{formatNumber(stat.calls)}</td>
                  <td className="px-2">{formatNumber(stat.ok)} <span className="text-xs text-slate-500">({formatPercent(stat.ok, stat.calls)})</span></td>
                  <td className="px-2 text-slate-700">{stat.rateLimit} / {stat.overloaded} / {stat.timeout} / {stat.otherFail}</td>
                  <td className={`px-2 ${speedTone(stat.avgOkMs)}`}>{formatSeconds(stat.avgOkMs)} · {formatSeconds(stat.p95OkMs)}</td>
                  <td className="px-2">{stat.thumbsUp} / {stat.thumbsDown}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ErrorList({ errors }: { errors: ErrorStat[] }) {
  return (
    <section className={card}>
      <h2 className="text-base font-bold text-slate-900">Các loại lỗi</h2>
      {errors.length === 0 ? <EmptyState variant="inline" title="Không có lỗi trong kỳ này." className="py-4 text-emerald-700" /> : (
        <ul className="mt-3 space-y-2">
          {errors.map((error) => (
            <li key={error.code} className="rounded-xl border border-rose-100 bg-rose-50/50 p-3">
              <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-rose-800">{errorLabel(error.code)}</p><span className="text-sm font-bold text-rose-800">{error.count}</span></div>
              <p className="mt-0.5 text-xs text-slate-500">Gần nhất: {error.lastAt}</p>
              {error.sample && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{error.sample}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function TopQuestionList({ questions }: { questions: TopQuestion[] }) {
  return (
    <section className={card}>
      <h2 className="text-base font-bold text-slate-900">Câu hỏi nhiều nhất</h2>
      {questions.length === 0 ? <EmptyState variant="inline" title="Chưa có câu hỏi." className="py-4" /> : (
        <ol className="mt-3 space-y-2">
          {questions.map((item, index) => (
            <li key={`${index}-${item.question}`} className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 w-5 shrink-0 text-right text-xs font-bold text-slate-400">{index + 1}</span>
              <p className="min-w-0 flex-1 break-words text-slate-800">{item.question}</p>
              <span className="shrink-0 text-right text-xs text-slate-500">
                <b className="text-slate-900">{item.count}</b> lần
                {item.errors > 0 && <span className="block text-rose-700">{item.errors} lỗi</span>}
                {item.thumbsDown > 0 && <span className="block text-amber-700">{item.thumbsDown} 👎</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
