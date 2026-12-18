import { callModel, type ModelFailure, type ModelUsage } from "@/lib/assistant/gemini-client";
import { markModelFailure, markModelSuccess, type ModelAttempt } from "@/lib/assistant/chat-log";

/**
 * Gọi chuỗi model kiểu "chạy đua" (hedged request):
 * - Gọi model đầu tiên; sau `hedgeDelayMs` mà chưa có trả lời → gọi thêm model kế tiếp song song.
 * - Model nào lỗi → gọi ngay model kế tiếp (không chờ hết hạn).
 * - Có câu trả lời đầu tiên → huỷ các lượt còn lại.
 * `hedgeDelayMs = 0` → gọi lần lượt như cũ (chỉ chuyển model khi model trước lỗi/quá giờ).
 * Có `onDelta` (stream): model ra chữ đầu tiên trước là người thắng — huỷ ngay các model khác,
 * chỉ đẩy chữ của model thắng ra ngoài. Model thắng lỗi giữa chừng thì không đổi model được nữa.
 */

/** Không bắt đầu thử model mới nếu thời gian còn lại ít hơn mức này. */
const MIN_ATTEMPT_MS = 4_000;
/** Số lượt gọi chạy song song tối đa (giữ hạn mức Gemini). */
const MAX_PARALLEL = 3;

export type RaceResult =
  | { ok: true; model: string; answer: string; usage: ModelUsage; attempts: ModelAttempt[]; failures: ModelFailure[]; aiMs: number }
  | { ok: false; attempts: ModelAttempt[]; failures: ModelFailure[]; aiMs: number };

export function raceModels(params: {
  models: string[];
  baseUrl: string;
  apiKey: string;
  messages: Array<{ role: string; content: string }>;
  reasoningEffort: string;
  perModelTimeoutMs: number;
  hedgeDelayMs: number;
  totalBudgetMs: number;
  onDelta?: (text: string) => void;
}): Promise<RaceResult> {
  const { models, perModelTimeoutMs, hedgeDelayMs } = params;
  const startedAt = Date.now();
  const deadline = startedAt + params.totalBudgetMs;
  const controllers = new Map<string, AbortController>(); // model → huỷ riêng từng lượt gọi
  const attempts: ModelAttempt[] = [];
  const failures: ModelFailure[] = [];
  const running = new Map<string, number>(); // model → lúc bắt đầu gọi

  return new Promise<RaceResult>((resolve) => {
    let nextIndex = 0;
    let done = false;
    let stopLaunching = false;
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined;
    let winner: string | null = null;

    /** Huỷ các lượt đang chạy (trừ `keep`), ghi là "cancelled" (vẫn tính vào lượt đã dùng của model). */
    const cancelOthers = (keep: string | null) => {
      running.forEach((callStartedAt, model) => {
        if (model === keep) return;
        attempts.push({ model, ok: false, reason: "cancelled", ms: Date.now() - callStartedAt });
        running.delete(model);
        controllers.get(model)?.abort();
      });
    };

    const finish = (result: { ok: true; model: string; answer: string; usage: ModelUsage } | { ok: false }) => {
      if (done) return;
      done = true;
      clearTimeout(hedgeTimer);
      cancelOthers(null);
      resolve({ ...result, attempts, failures, aiMs: Date.now() - startedAt } as RaceResult);
    };

    const launch = () => {
      clearTimeout(hedgeTimer);
      if (done || winner) return;
      const remaining = deadline - Date.now();
      if (stopLaunching || nextIndex >= models.length || remaining < MIN_ATTEMPT_MS) {
        if (running.size === 0) finish({ ok: false });
        return;
      }
      if (running.size >= MAX_PARALLEL) return; // lượt lỗi tiếp theo sẽ gọi lại launch()

      const model = models[nextIndex++];
      const callStartedAt = Date.now();
      running.set(model, callStartedAt);
      const controller = new AbortController();
      controllers.set(model, controller);
      const onDelta = params.onDelta;
      void callModel({
        baseUrl: params.baseUrl,
        apiKey: params.apiKey,
        model,
        messages: params.messages,
        timeoutMs: Math.min(perModelTimeoutMs, remaining),
        reasoningEffort: params.reasoningEffort,
        signal: controller.signal,
        streamTimeoutMs: Math.max(MIN_ATTEMPT_MS, deadline - Date.now()),
        onDelta: onDelta && ((text) => {
          if (done) return;
          if (!winner) {
            winner = model;
            clearTimeout(hedgeTimer);
            cancelOthers(model);
          }
          if (winner === model) onDelta(text);
        }),
      }).then((outcome) => {
        if (done || !running.has(model)) return; // lượt đã bị huỷ vì model khác thắng
        running.delete(model);
        const ms = Date.now() - callStartedAt;
        if (outcome.ok) {
          attempts.push({ model, ok: true, ms, thinkingTokens: outcome.usage.thinkingTokens ?? undefined });
          markModelSuccess(model);
          finish({ ok: true, model, answer: outcome.answer, usage: outcome.usage });
          return;
        }
        attempts.push({ model, ok: false, reason: outcome.reason, status: outcome.status, ms, detail: outcome.detail?.slice(0, 200) });
        markModelFailure(model, outcome.reason);
        failures.push(outcome);
        console.error("[Assistant] Model failed", { model, reason: outcome.reason, status: outcome.status, detail: outcome.detail });
        // Lỗi key/quyền thì đổi model cũng vô ích.
        if (outcome.reason === "auth") stopLaunching = true;
        // Đã đẩy chữ ra cho người dùng rồi thì không đổi sang model khác được.
        if (winner === model) {
          finish({ ok: false });
          return;
        }
        launch();
      });

      if (hedgeDelayMs > 0 && nextIndex < models.length) hedgeTimer = setTimeout(launch, hedgeDelayMs);
    };

    launch();
  });
}
