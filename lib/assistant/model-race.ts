import { callModel, type ModelFailure, type ModelUsage } from "@/lib/assistant/gemini-client";
import { markModelFailure, markModelSuccess, type ModelAttempt } from "@/lib/assistant/chat-log";

/**
 * Gọi chuỗi model kiểu "chạy đua" (hedged request):
 * - Gọi model đầu tiên; sau `hedgeDelayMs` mà chưa có trả lời → gọi thêm model kế tiếp song song.
 * - Model nào lỗi → gọi ngay model kế tiếp (không chờ hết hạn).
 * - Có câu trả lời đầu tiên → huỷ các lượt còn lại.
 * `hedgeDelayMs = 0` → gọi lần lượt như cũ (chỉ chuyển model khi model trước lỗi/quá giờ).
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
}): Promise<RaceResult> {
  const { models, perModelTimeoutMs, hedgeDelayMs } = params;
  const startedAt = Date.now();
  const deadline = startedAt + params.totalBudgetMs;
  const controller = new AbortController();
  const attempts: ModelAttempt[] = [];
  const failures: ModelFailure[] = [];
  const running = new Map<string, number>(); // model → lúc bắt đầu gọi

  return new Promise<RaceResult>((resolve) => {
    let nextIndex = 0;
    let done = false;
    let stopLaunching = false;
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = (result: { ok: true; model: string; answer: string; usage: ModelUsage } | { ok: false }) => {
      if (done) return;
      done = true;
      clearTimeout(hedgeTimer);
      // Ghi các lượt đang chạy dở là "cancelled" (vẫn tính vào lượt đã dùng của model).
      running.forEach((callStartedAt, model) => attempts.push({ model, ok: false, reason: "cancelled", ms: Date.now() - callStartedAt }));
      controller.abort();
      resolve({ ...result, attempts, failures, aiMs: Date.now() - startedAt } as RaceResult);
    };

    const launch = () => {
      clearTimeout(hedgeTimer);
      if (done) return;
      const remaining = deadline - Date.now();
      if (stopLaunching || nextIndex >= models.length || remaining < MIN_ATTEMPT_MS) {
        if (running.size === 0) finish({ ok: false });
        return;
      }
      if (running.size >= MAX_PARALLEL) return; // lượt lỗi tiếp theo sẽ gọi lại launch()

      const model = models[nextIndex++];
      const callStartedAt = Date.now();
      running.set(model, callStartedAt);
      void callModel({
        baseUrl: params.baseUrl,
        apiKey: params.apiKey,
        model,
        messages: params.messages,
        timeoutMs: Math.min(perModelTimeoutMs, remaining),
        reasoningEffort: params.reasoningEffort,
        signal: controller.signal,
      }).then((outcome) => {
        if (done) return;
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
        launch();
      });

      if (hedgeDelayMs > 0 && nextIndex < models.length) hedgeTimer = setTimeout(launch, hedgeDelayMs);
    };

    launch();
  });
}
