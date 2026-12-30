import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/permissions";
import { canManageHr } from "@/lib/auth/admin-account";
import {
  FILTER_LABELS,
  PERIOD_LABELS,
  getErrorStats,
  getLogs,
  getModelQuotas,
  getModelStats,
  getMonitorSummary,
  getTopQuestions,
  purgeOldLogs,
  type LogFilter,
  type MonitorPeriod,
} from "@/lib/assistant/monitor-queries";
import { ErrorList, ModelTable, QuotaPanel, SummaryCards, TopQuestionList } from "@/components/admin/ai-monitor/monitor-overview";
import LogList from "@/components/admin/ai-monitor/log-list";
import AiSettingsForm from "@/components/admin/ai-monitor/ai-settings-form";
import { getAiSettings, getEnvSettings } from "@/lib/assistant/ai-settings";
import { parsePageRequest, type PageParams } from "@/lib/pagination";
import { SOURCES } from "@/lib/assistant/catalog";

export const metadata = { title: "Giám sát trợ lý AI" };

type SearchParams = { settings?: string; period?: string; filter?: string; model?: string; q?: string } & PageParams;

function pick<T extends string>(value: string | undefined, allowed: Record<T, string>, fallback: T): T {
  return value && Object.prototype.hasOwnProperty.call(allowed, value) ? (value as T) : fallback;
}

export default async function AiMonitorPage(props: { searchParams?: Promise<SearchParams> }) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  if (!canManageHr(user)) redirect("/");

  const period = pick<MonitorPeriod>(searchParams?.period, PERIOD_LABELS, "today");
  const filter = pick<LogFilter>(searchParams?.filter, FILTER_LABELS, "all");
  const model = (searchParams?.model || "").trim().slice(0, 100);
  const search = (searchParams?.q || "").trim().slice(0, 100);
  const page = parsePageRequest(searchParams ?? {});

  const settings = await getAiSettings({ fresh: true });
  let data;
  try {
    await purgeOldLogs();
    const [summary, modelStats, quotas, errors, topQuestions, logs] = await Promise.all([
      getMonitorSummary(period),
      getModelStats(period),
      getModelQuotas(),
      getErrorStats(period),
      getTopQuestions(period),
      getLogs({ period, filter, model, search, page }),
    ]);
    data = { summary, modelStats, quotas, errors, topQuestions, logs };
  } catch {
    data = null;
  }

  return (
    <main className="mx-auto max-w-6xl space-y-4">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-slate-900">Giám sát trợ lý AI</h1>
            <p className="mt-1 text-sm text-slate-600">Câu hỏi, lỗi, model trả lời, hạn mức, tốc độ và độ chính xác do người dùng chấm. Nhật ký giữ 90 ngày.</p>
          </div>
          <nav aria-label="Kỳ thống kê" className="flex shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(Object.keys(PERIOD_LABELS) as MonitorPeriod[]).map((key) => (
              <Link
                key={key}
                href={`/admin/ai-monitor?period=${key}`}
                aria-current={key === period ? "page" : undefined}
                className={`inline-flex min-h-11 mouse:min-h-0 items-center rounded-lg px-3 py-1.5 text-sm font-medium ${key === period ? "bg-white text-emerald-800 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
              >
                {PERIOD_LABELS[key]}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <AiSettingsForm settings={settings} recommended={getEnvSettings()} sources={SOURCES.map(({ key, label }) => ({ key, label }))} defaultOpen={searchParams?.settings === "open"} />

      {!data ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          Chưa đọc được nhật ký AI. Hãy chạy <code>migrations/016_ai_chat_logs.sql</code> trên cơ sở dữ liệu rồi tải lại trang.
        </div>
      ) : (
        <>
          <SummaryCards summary={data.summary} />
          <QuotaPanel quotas={data.quotas} />
          <ModelTable stats={data.modelStats} />
          <div className="grid gap-4 lg:grid-cols-2">
            <TopQuestionList questions={data.topQuestions} />
            <ErrorList errors={data.errors} />
          </div>
          <LogList
            rows={data.logs.rows}
            controls={data.logs.controls}
            period={period}
            filter={filter}
            model={model}
            search={search}
            models={data.quotas.map((quota) => quota.model)}
          />
        </>
      )}
    </main>
  );
}
