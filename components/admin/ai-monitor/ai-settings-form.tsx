"use client";

import { useMemo, useState } from "react";
import ConfirmDialog from "@/components/shared/confirm-dialog";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, FlaskConical, LoaderCircle, Plus, RotateCcw, Save, Settings2, Sparkles, Trash2 } from "lucide-react";
import type { AiSettings, ReasoningEffort } from "@/lib/assistant/ai-settings";
import { buildModelChain, DEMOTED_MODELS } from "@/lib/assistant/model-chain";
import ModelChainPreview from "./model-chain-preview";
import { ROLE_LABELS } from "@/lib/auth/role-labels";
import { errorLabel, formatSeconds } from "./format";

const EFFORT_OPTIONS: Array<{ value: ReasoningEffort; label: string }> = [
  { value: "none", label: "Không gửi — để model tự quyết" },
  { value: "minimal", label: "Tối thiểu — khuyên dùng" },
  { value: "low", label: "Thấp — chậm hơn ~2–3s" },
  { value: "medium", label: "Vừa — chậm" },
  { value: "high", label: "Cao — chậm nhất" },
];
const TIMEOUT_OPTIONS = [10_000, 15_000, 20_000, 30_000];
const HEDGE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: "Tắt — chỉ chuyển khi model trước lỗi" },
  { value: 1_500, label: "Sau 1,5 giây — khuyên dùng" },
  { value: 2_000, label: "Sau 2 giây" },
  { value: 3_000, label: "Sau 3 giây" },
  { value: 4_000, label: "Sau 4 giây" },
  { value: 6_000, label: "Sau 6 giây" },
];
const MODEL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._\-/:]{0,79}$/;
const MAX_MODELS = 10;
const ROUND_OPTIONS = [3, 4, 5, 6, 8, 10];
const ROLE_ORDER = ["STAFF", "TEAM_LEAD", "MANAGER", "ACCOUNTANT", "DIRECTOR", "SECURITY", "ADMIN"] as const;
type RoleKey = (typeof ROLE_ORDER)[number];
export type SourceOption = { key: string; label: string };

type TestState = { status: "running" } | { status: "ok"; ms: number; sample: string } | { status: "fail"; ms: number; text: string };
type Row = { key: number; model: string; enabled: boolean; rpm: string; rpd: string; test?: TestState };

let nextKey = 1;
const toRows = (settings: AiSettings): Row[] =>
  settings.models.map((item) => ({ key: nextKey++, model: item.model, enabled: item.enabled, rpm: item.rpm?.toString() ?? "", rpd: item.rpd?.toString() ?? "" }));

const toLimit = (value: string) => (value.trim() === "" ? null : Number(value));

const toLimitInputs = (settings: AiSettings) =>
  Object.fromEntries(ROLE_ORDER.map((role) => [role, settings.dailyLimits[role]?.toString() ?? ""])) as Record<RoleKey, string>;

export default function AiSettingsForm({ settings, recommended, sources, defaultOpen = false }: {
  settings: AiSettings;
  /** Thứ tự model đề xuất (mặc định trong code/.env, đã đo tốc độ) — dùng cho nút "Dùng thứ tự đề xuất". */
  recommended: AiSettings;
  sources: SourceOption[];
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() => toRows(settings));
  const [effort, setEffort] = useState<ReasoningEffort>(settings.reasoningEffort);
  const [timeoutMs, setTimeoutMs] = useState(settings.perModelTimeoutMs);
  const [hedgeMs, setHedgeMs] = useState(settings.hedgeDelayMs);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [maxRounds, setMaxRounds] = useState(settings.maxRounds);
  const [dailyLimits, setDailyLimits] = useState(() => toLimitInputs(settings));
  const [disabledSources, setDisabledSources] = useState<string[]>(settings.disabledSources);
  const [extraInstructions, setExtraInstructions] = useState(settings.extraInstructions);
  const [busy, setBusy] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  /** Model đã có trong cài đặt đang chạy hoặc trong danh sách đề xuất thì không bắt thử lại; model mới phải "Thử" thành công mới cho lưu. */
  const savedModels = useMemo(
    () => new Set([...settings.models, ...recommended.models].map((item) => item.model)),
    [settings, recommended],
  );
  const recommendedOrder = recommended.models.map((item) => item.model).join(",");
  const differsFromRecommended =
    settings.models.filter((item) => item.enabled).map((item) => item.model).join(",") !== recommendedOrder ||
    settings.perModelTimeoutMs !== recommended.perModelTimeoutMs ||
    settings.hedgeDelayMs !== recommended.hedgeDelayMs;
  const formMatchesRecommended =
    rows.filter((row) => row.enabled).map((row) => row.model.trim()).join(",") === recommendedOrder && timeoutMs === recommended.perModelTimeoutMs && hedgeMs === recommended.hedgeDelayMs;

  /** Nạp thứ tự model + thời gian chờ đề xuất vào form (chưa lưu; Admin bấm Lưu để áp dụng). */
  function applyRecommended() {
    setRows(toRows(recommended));
    setTimeoutMs(recommended.perModelTimeoutMs);
    setHedgeMs(recommended.hedgeDelayMs);
    setMessage({ tone: "ok", text: "Đã nạp thứ tự đề xuất vào form. Bấm \"Lưu cài đặt\" để áp dụng." });
  }

  /** Thứ tự máy chủ sẽ gọi theo form hiện tại (cùng logic với máy chủ) và theo cài đặt đang lưu. */
  const chain = useMemo(
    () => buildModelChain(rows.map((row) => ({ model: row.model.trim(), enabled: row.enabled })).filter((row) => MODEL_NAME_PATTERN.test(row.model))),
    [rows],
  );
  const savedChain = useMemo(() => buildModelChain(settings.models), [settings]);
  const formChanged = chain.map((entry) => entry.model).join(",") !== savedChain.map((entry) => entry.model).join(",");

  const update = (key: number, patch: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const move = (index: number, delta: number) =>
    setRows((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item);
      return next;
    });

  function validate(): string | null {
    if (!rows.length) return "Cần ít nhất 1 model.";
    if (!rows.some((row) => row.enabled)) return "Cần bật ít nhất 1 model.";
    const names = rows.map((row) => row.model.trim());
    const invalid = names.find((name) => !MODEL_NAME_PATTERN.test(name));
    if (invalid !== undefined) return `Tên model không hợp lệ: "${invalid || "(trống)"}".`;
    if (new Set(names).size !== names.length) return "Có tên model bị trùng.";
    for (const row of rows) {
      for (const value of [row.rpm, row.rpd]) {
        if (value.trim() !== "" && (!/^\d+$/.test(value.trim()) || Number(value) < 1)) return `Hạn mức của ${row.model} phải là số nguyên dương hoặc để trống.`;
      }
      if (row.enabled && !savedModels.has(row.model.trim()) && row.test?.status !== "ok") {
        return `Hãy bấm "Thử" model mới ${row.model.trim()} thành công trước khi lưu.`;
      }
    }
    for (const role of ROLE_ORDER) {
      const value = dailyLimits[role].trim();
      if (value !== "" && !/^\d+$/.test(value)) return `Số câu/ngày của ${ROLE_LABELS[role]} phải là số nguyên không âm hoặc để trống.`;
    }
    return null;
  }

  async function testModel(row: Row) {
    const model = row.model.trim();
    if (!MODEL_NAME_PATTERN.test(model)) {
      update(row.key, { test: { status: "fail", ms: 0, text: "Tên model không hợp lệ" } });
      return;
    }
    update(row.key, { test: { status: "running" } });
    try {
      const response = await fetch("/api/admin/ai-settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, reasoningEffort: effort }),
      });
      const data = await response.json().catch(() => null);
      if (data?.ok) update(row.key, { test: { status: "ok", ms: data.ms, sample: data.sample } });
      else {
        const text = data?.reason ? `${errorLabel(data.reason)}${data.status ? ` (${data.status})` : ""}${data.detail ? ` — ${data.detail}` : ""}` : data?.error || "Không thử được";
        update(row.key, { test: { status: "fail", ms: data?.ms ?? 0, text } });
      }
    } catch {
      update(row.key, { test: { status: "fail", ms: 0, text: "Không kết nối được máy chủ" } });
    }
  }

  async function save() {
    const problem = validate();
    if (problem) {
      setMessage({ tone: "error", text: problem });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/ai-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          models: rows.map((row) => ({ model: row.model.trim(), enabled: row.enabled, rpm: toLimit(row.rpm), rpd: toLimit(row.rpd) })),
          reasoningEffort: effort,
          perModelTimeoutMs: timeoutMs,
          hedgeDelayMs: hedgeMs,
          enabled,
          maxRounds,
          dailyLimits: Object.fromEntries(ROLE_ORDER.filter((role) => dailyLimits[role].trim() !== "").map((role) => [role, Number(dailyLimits[role])])),
          disabledSources,
          extraInstructions,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Không lưu được.");
      setMessage({ tone: "ok", text: "Đã lưu. Áp dụng cho câu hỏi tiếp theo (chậm nhất sau 15 giây)." });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Không lưu được." });
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setConfirmingReset(false);
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/ai-settings", { method: "DELETE" });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.settings) throw new Error(data?.error || "Không khôi phục được.");
      setRows(toRows(data.settings));
      setEffort(data.settings.reasoningEffort);
      setTimeoutMs(data.settings.perModelTimeoutMs);
      setHedgeMs(data.settings.hedgeDelayMs);
      setEnabled(data.settings.enabled);
      setMaxRounds(data.settings.maxRounds);
      setDailyLimits(toLimitInputs(data.settings));
      setDisabledSources(data.settings.disabledSources);
      setExtraInstructions(data.settings.extraInstructions);
      setMessage({ tone: "ok", text: "Đã khôi phục cấu hình mặc định từ .env." });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Không khôi phục được." });
    } finally {
      setBusy(false);
    }
  }

  const input = "h-11 mouse:h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100";
  const iconButton = "inline-flex h-11 mouse:h-10 w-11 mouse:w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40";
  return (
    <details id="cai-dat-ai" open={defaultOpen || undefined} className="group scroll-mt-20 rounded-2xl border border-slate-200 bg-white shadow-xs">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900"><Settings2 className="h-5 w-5 text-emerald-700" />Cài đặt AI</h2>
          <p className="mt-1 text-xs text-slate-500">
            {settings.source === "db"
              ? `Đang dùng cài đặt trên web · cập nhật ${settings.updatedAt ?? ""}${settings.updatedByName ? ` bởi ${settings.updatedByName}` : ""}`
              : "Đang dùng cấu hình mặc định (.env / đề xuất trong code)"}
            {" · "}Model chính: <b>{savedChain[0]?.model}</b>{" · "}{savedChain.length} model trong chuỗi
          </p>
        </div>
        <span className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 group-open:hidden">Mở</span>
        <span className="hidden shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 group-open:inline">Đóng</span>
      </summary>

      <div className="space-y-4 border-t border-slate-200 p-4 sm:p-5">
        <p className="text-xs text-slate-500">
          Thứ tự từ trên xuống = thứ tự gọi: model bật đầu tiên là model chính, model sau chỉ được gọi khi model trước lỗi (429/404/quá tải/quá giờ); model bị treo được bỏ qua 10 phút. Hạn mức (lượt/phút, lượt/ngày) chỉ để theo dõi — lấy trong Google AI Studio &gt; Rate limits. API key vẫn đặt trong .env.
        </p>

        {differsFromRecommended && (
          <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 break-words">
              Thứ tự đang dùng khác thứ tự đề xuất (đã đo tốc độ): <b>{recommended.models.map((item) => item.model).join(" → ")}</b>, chờ chữ đầu {recommended.perModelTimeoutMs / 1000} giây, gửi lặp {recommended.hedgeDelayMs ? `sau ${recommended.hedgeDelayMs / 1000} giây` : "tắt"}.
            </p>
            <button type="button" onClick={applyRecommended} disabled={busy || formMatchesRecommended} className="inline-flex h-11 mouse:h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
              <Sparkles className="h-4 w-4" />Dùng thứ tự đề xuất
            </button>
          </div>
        )}

        <ol className="space-y-2">
          {rows.map((row, index) => {
            const name = row.model.trim();
            const demotedReason = Object.prototype.hasOwnProperty.call(DEMOTED_MODELS, name) ? DEMOTED_MODELS[name] : null;
            const position = chain.findIndex((entry) => entry.model === name);
            const label = !row.enabled ? "Tắt" : demotedReason ? "Luôn cuối" : position === 0 ? "Chính" : position > 0 ? `Dự phòng ${position}` : "—";
            return (
              <li key={row.key} className={`rounded-xl border p-3 ${row.enabled ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50"}`}>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-[auto_minmax(0,1fr)_7rem_7rem_auto] md:items-center">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input type="checkbox" checked={row.enabled} onChange={(event) => update(row.key, { enabled: event.target.checked })} className="h-4 w-4 accent-emerald-700" />
                    <span className="w-20">{label}</span>
                  </label>
                  <input value={row.model} onChange={(event) => update(row.key, { model: event.target.value, test: undefined })} maxLength={80} placeholder="vd. gemini-3.1-flash-lite" aria-label="Tên model" className={input} />
                  <div className="grid grid-cols-2 gap-2 md:contents">
                    <input value={row.rpm} onChange={(event) => update(row.key, { rpm: event.target.value })} inputMode="numeric" placeholder="Lượt/phút" aria-label="Hạn mức lượt mỗi phút" className={input} />
                    <input value={row.rpd} onChange={(event) => update(row.key, { rpd: event.target.value })} inputMode="numeric" placeholder="Lượt/ngày" aria-label="Hạn mức lượt mỗi ngày" className={input} />
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => void testModel(row)} disabled={busy || row.test?.status === "running"} className="inline-flex h-11 mouse:h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50">
                      {row.test?.status === "running" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />}Thử
                    </button>
                    <button type="button" onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label="Lên trên" className={iconButton}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" onClick={() => move(index, 1)} disabled={busy || index === rows.length - 1} aria-label="Xuống dưới" className={iconButton}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))} disabled={busy || rows.length === 1} aria-label="Xoá model" className={`${iconButton} hover:text-rose-700`}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
                {demotedReason && row.enabled && (
                  <p className="mt-2 break-words text-xs text-amber-800">
                    Model này luôn được gọi sau cùng, dù đặt ở vị trí nào: {demotedReason}. Muốn bỏ hẳn thì bỏ tích để tắt.
                  </p>
                )}
                {row.test && row.test.status !== "running" && (
                  <p className={`mt-2 break-words text-xs ${row.test.status === "ok" ? "text-emerald-700" : "text-rose-700"}`}>
                    {row.test.status === "ok" ? `✓ Chạy được · ${formatSeconds(row.test.ms)} · “${row.test.sample}”` : `✗ ${row.test.text}${row.test.ms ? ` · ${formatSeconds(row.test.ms)}` : ""}`}
                  </p>
                )}
              </li>
            );
          })}
        </ol>

        <button type="button" onClick={() => setRows((current) => [...current, { key: nextKey++, model: "", enabled: true, rpm: "", rpd: "" }])} disabled={busy || rows.length >= MAX_MODELS} className="inline-flex h-11 mouse:h-10 items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <Plus className="h-4 w-4" />Thêm model
        </button>

        <ModelChainPreview chain={chain} unsaved={formChanged} />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">
            Mức suy nghĩ (reasoning)
            <select value={effort} onChange={(event) => setEffort(event.target.value as ReasoningEffort)} className={`mt-1 ${input}`}>
              {EFFORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Thời gian chờ mỗi model trước khi chuyển model dự phòng
            <select value={timeoutMs} onChange={(event) => setTimeoutMs(Number(event.target.value))} className={`mt-1 ${input}`}>
              {TIMEOUT_OPTIONS.map((ms) => <option key={ms} value={ms}>{ms / 1000} giây</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Gửi lặp sang model dự phòng khi model đang gọi chậm
            <select value={hedgeMs} onChange={(event) => setHedgeMs(Number(event.target.value))} className={`mt-1 ${input}`}>
              {HEDGE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <span className="mt-1 block font-normal text-slate-500">Model chưa trả lời sau mức này → gọi thêm model kế tiếp, lấy model trả trước, huỷ model kia. Tốn thêm lượt gọi khi Gemini chậm.</span>
          </label>
          <label className="text-xs font-medium text-slate-700">
            Số vòng tra dữ liệu tối đa mỗi câu hỏi
            <select value={maxRounds} onChange={(event) => setMaxRounds(Number(event.target.value))} className={`mt-1 ${input}`}>
              {ROUND_OPTIONS.map((value) => <option key={value} value={value}>{value} vòng{value === 6 ? " — khuyên dùng" : ""}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="h-4 w-4 accent-emerald-700" />
            Bật trợ lý AI cho người dùng
          </label>
        </div>

        <fieldset className="rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-xs font-semibold text-slate-700">Số câu hỏi tối đa mỗi ngày theo vai trò</legend>
          <p className="mb-2 text-xs text-slate-500">Để trống = không giới hạn. Người có nhiều vai trò dùng mức cao nhất. Câu trả lời ngay từ FAQ không tính lượt.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ROLE_ORDER.map((role) => (
              <label key={role} className="text-xs text-slate-600">
                {ROLE_LABELS[role]}
                <input value={dailyLimits[role]} onChange={(event) => setDailyLimits((current) => ({ ...current, [role]: event.target.value }))} inputMode="numeric" placeholder="Không giới hạn" className={`mt-1 ${input}`} />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-xs font-semibold text-slate-700">Nguồn dữ liệu trợ lý được tra</legend>
          <p className="mb-2 text-xs text-slate-500">Bỏ chọn để tắt một nguồn cho mọi người. Mỗi nguồn vẫn chỉ trả dữ liệu trong phạm vi quyền của người hỏi.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {sources.map((source) => (
              <label key={source.key} className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={!disabledSources.includes(source.key)} onChange={(event) => setDisabledSources((current) => (event.target.checked ? current.filter((key) => key !== source.key) : [...current, source.key]))} className="h-4 w-4 accent-emerald-700" />
                {source.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block text-xs font-medium text-slate-700">
          Lời dặn thêm cho trợ lý (không bắt buộc)
          <textarea value={extraInstructions} onChange={(event) => setExtraInstructions(event.target.value)} maxLength={2000} rows={3} placeholder="vd. Khi nhắc tới phép năm, luôn nhắc nhân viên nộp đơn trước 3 ngày." className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
          <span className="mt-1 block text-right text-[11px] text-slate-400">{extraInstructions.length}/2000</span>
        </label>

        {message && <p role={message.tone === "error" ? "alert" : "status"} className={`rounded-xl px-3 py-2 text-sm ${message.tone === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>{message.text}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setConfirmingReset(true)} disabled={busy || settings.source === "env"} className="inline-flex h-11 mouse:h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <RotateCcw className="h-4 w-4" />Khôi phục mặc định (.env)
          </button>
          <button type="button" onClick={() => void save()} disabled={busy} className="inline-flex h-11 mouse:h-10 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Lưu cài đặt
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={confirmingReset}
        title="Khôi phục cấu hình mặc định?"
        message="Cài đặt AI trên web sẽ bị xoá và hệ thống dùng lại cấu hình trong .env."
        confirmLabel="Khôi phục"
        onCancel={() => setConfirmingReset(false)}
        onConfirm={() => void reset()}
      />
    </details>
  );
}
