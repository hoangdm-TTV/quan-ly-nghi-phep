import { describe, expect, it } from "vitest";
import { buildModelChain, MAX_CHAIN_MODELS, RECOMMENDED_MODELS } from "@/lib/assistant/model-chain";

const models = (list: Array<[string, boolean]>) => list.map(([model, enabled]) => ({ model, enabled }));
const names = (list: Array<[string, boolean]>) => buildModelChain(models(list)).map((entry) => entry.model);

describe("buildModelChain", () => {
  it("cài đặt cũ chỉ có model quá tải → vẫn nối thêm model đề xuất phía sau (đánh dấu tự thêm)", () => {
    const chain = buildModelChain(models([["gemini-3.8-flash", true]]));
    expect(chain.map((entry) => entry.model)).toEqual(["gemini-3.8-flash", ...RECOMMENDED_MODELS]);
    expect(chain[0].origin).toBe("settings");
    expect(chain.slice(1).every((entry) => entry.origin === "auto")).toBe(true);
  });

  it("gemini-4-hydrogen luôn bị đẩy xuống cuối, dù đặt đầu tiên", () => {
    const chain = buildModelChain(models([["gemini-4-hydrogen", true], ["gemini-3.8-flash", true]]));
    expect(chain[0].model).toBe("gemini-3.8-flash");
    expect(chain.at(-1)).toMatchObject({ model: "gemini-4-hydrogen", demoted: true, origin: "settings" });
    expect(chain.slice(1, -1).map((entry) => entry.model)).toEqual(RECOMMENDED_MODELS);
  });

  it("giữ thứ tự Admin đã lưu, không lặp model đã có", () => {
    const chain = names([["gemini-3.5-flash", true], ["gemini-3.1-flash-lite", true]]);
    expect(chain.slice(0, 2)).toEqual(["gemini-3.5-flash", "gemini-3.1-flash-lite"]);
    expect(new Set(chain).size).toBe(chain.length);
  });

  it("model Admin đã tắt thì không thêm lại", () => {
    const chain = names([["gemini-4-hydrogen", true], ["gemini-3-flash-preview", false]]);
    expect(chain).not.toContain("gemini-3-flash-preview");
    expect(chain).toContain("gemini-3.1-flash-lite");
  });

  it("không vượt quá số model tối đa", () => {
    const many = Array.from({ length: MAX_CHAIN_MODELS }, (_, i) => [`m-${i}`, true] as [string, boolean]);
    expect(names(many)).toHaveLength(MAX_CHAIN_MODELS);
  });
});
