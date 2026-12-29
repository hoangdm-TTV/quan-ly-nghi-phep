import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { orderModelsByHealth } from "@/lib/assistant/chat-log";
import { runAgent } from "@/lib/assistant/gemini-agent";

/** Gemini giả: mỗi model một hành vi theo lượt gọi. Không gọi mạng. */
type Reply = { afterMs: number; status?: number; parts?: object[] };
let calls: string[];
let script: Record<string, Reply[]>;

const sse = (parts: object[]) => `data: ${JSON.stringify({ candidates: [{ content: { parts }, finishReason: "STOP" }] })}\n\n`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  calls = [];
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    const model = /models\/([^:]+):/.exec(url)![1];
    calls.push(model);
    const reply = script[model].shift()!;
    return new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => resolve(new Response(reply.parts ? sse(reply.parts) : "{}", { status: reply.status ?? 200 })), reply.afterMs);
      init.signal!.addEventListener("abort", () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); });
    });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function run(models: string[]) {
  const startedAt = Date.now();
  let took = 0;
  const promise = runAgent({
    apiKey: "x", models, systemPrompt: "", contents: [{ role: "user", parts: [{ text: "hỏi" }] }], tool: {}, execute: async () => ({ ok: 1 }),
    maxRounds: 4, reasoningEffort: "none", perModelTimeoutMs: 15_000, totalBudgetMs: 60_000, hedgeDelayMs: 1_500, emit: () => {},
  }).then((result) => { took = Date.now() - startedAt; return result; });
  await vi.advanceTimersByTimeAsync(20_000);
  return { result: await promise, took };
}

describe("gọi model có gửi lặp", () => {
  it("model chính im lặng, model dự phòng hết lượt → gọi ngay model thứ ba", async () => {
    script = { "a-1": [{ afterMs: 9_000, parts: [{ text: "chậm" }] }], "b-1": [{ afterMs: 200, status: 429 }], "c-1": [{ afterMs: 800, parts: [{ text: "nhanh" }] }] };
    const { result, took } = await run(["a-1", "b-1", "c-1"]);
    expect(result).toMatchObject({ ok: true, answer: "nhanh", model: "c-1" });
    expect(took).toBeLessThan(3_000);
    expect(calls).toEqual(["a-1", "b-1", "c-1"]);
    // Model vừa nghẽn và model hết lượt được xếp sau cho câu hỏi kế tiếp.
    expect(orderModelsByHealth(["a-1", "b-1", "c-1"])[0]).toBe("c-1");
  });

  it("vòng sau gọi trước model vừa thắng", async () => {
    script = {
      "a-2": [{ afterMs: 9_000, parts: [{ text: "chậm" }] }],
      "b-2": [{ afterMs: 500, parts: [{ functionCall: { name: "tra_cuu", args: {} } }] }, { afterMs: 500, parts: [{ text: "xong" }] }],
    };
    const { result, took } = await run(["a-2", "b-2"]);
    expect(result).toMatchObject({ ok: true, answer: "xong", rounds: 2 });
    expect(calls).toEqual(["a-2", "b-2", "b-2"]);
    expect(took).toBeLessThan(3_000);
  });

  it("model chính trả lời bình thường → không gọi thêm model nào", async () => {
    script = { "a-3": [{ afterMs: 900, parts: [{ text: "ok" }] }], "b-3": [] };
    expect((await run(["a-3", "b-3"])).result).toMatchObject({ ok: true, model: "a-3" });
    expect(calls).toEqual(["a-3"]);
  });
});
