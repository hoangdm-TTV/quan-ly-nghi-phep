import Form from "next/form";
import Link from "next/link";
import {
  FILTER_LABELS,
  LOG_PAGE_SIZE,
  type LogFilter,
  type LogRow,
  type MonitorPeriod,
} from "@/lib/assistant/monitor-queries";
import { ROLE_LABELS } from "@/lib/auth/role-labels";
import { errorLabel, formatSeconds, speedTone } from "./format";
import EmptyState from "@/components/shared/empty-state";

type Props = {
  rows: LogRow[];
  total: number;
  page: number;
  period: MonitorPeriod;
  filter: LogFilter;
  model: string;
  search: string;
  models: string[];
};

function buildHref(base: { period: MonitorPeriod; filter: LogFilter; model: string; search: string }, page: number) {
  const params = new URLSearchParams({ period: base.period, filter: base.filter });
  if (base.model) params.set("model", base.model);
  if (base.search) params.set("q", base.search);
  if (page > 1) params.set("page", String(page));
  return `/admin/ai-monitor?${params.toString()}#nhat-ky`;
}

export default function LogList({ rows, total, page, period, filter, model, search, models }: Props) {
  const pages = Math.max(1, Math.ceil(total / LOG_PAGE_SIZE));
  const base = { period, filter, model, search };
  return (
    <section id="nhat-ky" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 className="text-base font-bold text-slate-900">Nhật ký câu hỏi <span className="text-sm font-normal text-slate-500">({total})</span></h2>

      <Form key={`${filter}:${model}:${search}`} action="/admin/ai-monitor#nhat-ky" prefetch={false} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[10rem_12rem_1fr_auto]">
        <input type="hidden" name="period" value={period} />
        <select name="filter" defaultValue={filter} aria-label="Lọc" className="h-11 mouse:h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
          {(Object.keys(FILTER_LABELS) as LogFilter[]).map((key) => <option key={key} value={key}>{FILTER_LABELS[key]}</option>)}
        </select>
        <select name="model" defaultValue={model} aria-label="Model trả lời" className="h-11 mouse:h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
          <option value="">Mọi model</option>
          {models.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <input name="q" defaultValue={search} maxLength={100} placeholder="Tìm câu hỏi hoặc tên người hỏi…" aria-label="Tìm kiếm" className="h-11 mouse:h-10 rounded-xl border border-slate-300 px-3 text-sm sm:col-span-2 lg:col-span-1" />
        <button type="submit" className="h-11 mouse:h-10 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark sm:col-span-2 lg:col-span-1">Lọc</button>
      </Form>

      {rows.length === 0 ? <EmptyState variant="inline" title="Không có câu hỏi phù hợp." className="py-6" /> : (
        <ul className="mt-4 space-y-2">
          {rows.map((row) => (
            <li key={row.id}>
              <details className="group rounded-xl border border-slate-200 open:bg-slate-50">
                <summary className="flex cursor-pointer list-none flex-col gap-1 p-3 sm:flex-row sm:items-start sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium text-slate-900">{row.question}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {row.created_at} · {row.full_name ?? "Tài khoản đã xoá"}
                      {row.user_roles?.length ? ` · ${row.user_roles.map((role) => ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role).join(", ")}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
                    {row.status === "ok"
                      ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">{row.model}</span>
                      : <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-800">{errorLabel(row.error_code)}</span>}
                    {row.tool_calls.length > 0 && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-800">{row.tool_calls.length} lần tra</span>}
                    {row.attempts.some((attempt) => !attempt.ok) && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">{row.attempts.length} lượt gọi</span>}
                    <span className={`font-semibold ${speedTone(row.total_ms)}`}>{formatSeconds(row.total_ms)}</span>
                    {row.feedback === 1 && <span title="Người dùng chấm đúng">👍</span>}
                    {row.feedback === -1 && <span title="Người dùng chấm sai">👎</span>}
                  </div>
                </summary>
                <div className="space-y-3 border-t border-slate-200 p-3 text-sm">
                  {row.answer
                    ? <div><p className="mb-1 text-xs font-semibold text-slate-500">Câu trả lời</p><p className="whitespace-pre-wrap break-words text-slate-800">{row.answer}</p></div>
                    : <p className="text-rose-700">{row.error_message}</p>}
                  {row.tool_calls.length > 0 && (
                    <div>
                      <p className="mb-1 text-xs font-semibold text-slate-500">Dữ liệu đã tra{row.rounds ? ` · ${row.rounds} vòng` : ""}</p>
                      <ol className="space-y-1 text-xs">
                        {row.tool_calls.map((call, index) => (
                          <li key={index} className="break-words">
                            <span className={call.ok ? "text-emerald-700" : "text-rose-700"}>{call.ok ? "✓" : "✗"}</span>{" "}
                            <b>{call.source}</b> · {formatSeconds(call.ms)}{call.rows !== undefined ? ` · ${call.rows} dòng` : ""}{call.truncated ? " · bị cắt bớt" : ""}
                            {Object.keys(call.args).length > 0 && <code className="ml-1 rounded bg-slate-100 px-1 text-[11px] text-slate-600">{JSON.stringify(call.args)}</code>}
                            {call.error && <span className="text-rose-700"> — {call.error}</span>}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  <div>
                    <p className="mb-1 text-xs font-semibold text-slate-500">Các lượt gọi model</p>
                    <ol className="space-y-1 text-xs">
                      {row.attempts.length === 0 && <li className="text-slate-500">Không gọi model nào (lỗi trước khi gọi).</li>}
                      {row.attempts.map((attempt, index) => (
                        <li key={index} className="break-words">
                          <span className={attempt.ok ? "text-emerald-700" : "text-rose-700"}>{attempt.ok ? "✓" : "✗"}</span>{" "}
                          {attempt.round ? `Vòng ${attempt.round}: ` : ""}<b>{attempt.model}</b> · {formatSeconds(attempt.ms)}{attempt.thinkingTokens ? ` · ${attempt.thinkingTokens} token suy nghĩ` : ""}
                          {!attempt.ok && <> · {errorLabel(attempt.reason)}{attempt.status ? ` (${attempt.status})` : ""}{attempt.detail ? ` — ${attempt.detail}` : ""}</>}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <p className="text-xs text-slate-500">
                    Chuẩn bị dữ liệu {formatSeconds(row.prepare_ms)} · Gọi AI {formatSeconds(row.ai_ms)} · Tổng {formatSeconds(row.total_ms)}
                    {row.prompt_tokens !== null && ` · Token vào ${row.prompt_tokens} / ra ${row.completion_tokens ?? "—"}`}
                  </p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Phân trang" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={buildHref(base, page - 1)} className="inline-flex min-h-11 mouse:min-h-0 items-center rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50">← Trước</Link> : <span />}
          <span className="text-slate-500">Trang {page}/{pages}</span>
          {page < pages ? <Link href={buildHref(base, page + 1)} className="inline-flex min-h-11 mouse:min-h-0 items-center rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50">Sau →</Link> : <span />}
        </nav>
      )}
    </section>
  );
}
