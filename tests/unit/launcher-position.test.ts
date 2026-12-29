import { describe, expect, it } from "vitest";
import { DEFAULT_POSITION, parsePosition, snapPosition } from "@/components/assistant/launcher-position";

const area = { left: 288, right: 1366, highestTop: 80, lowestTop: 680 };

describe("chỗ đặt nút trợ lý", () => {
  it("bám cạnh gần hơn, tính theo vùng nội dung chứ không theo cả màn hình", () => {
    expect(snapPosition({ centerX: 800, top: 380 }, area)).toEqual({ side: "left", up: 0.5 });
    expect(snapPosition({ centerX: 850, top: 380 }, area)).toEqual({ side: "right", up: 0.5 });
  });

  it("không vượt thanh trên cùng và thanh dưới, kể cả màn hình quá thấp", () => {
    expect(snapPosition({ centerX: 0, top: -50 }, area).up).toBe(1);
    expect(snapPosition({ centerX: 0, top: 900 }, area).up).toBe(0);
    expect(snapPosition({ centerX: 0, top: 90 }, { ...area, lowestTop: 60 }).up).toBe(0);
  });

  it("dữ liệu lưu hỏng thì về mặc định, lệch khoảng thì kéo về", () => {
    for (const raw of [null, "", "{", "5", '{"side":"top","up":0}', '{"side":"left"}']) {
      expect(parsePosition(raw)).toEqual(DEFAULT_POSITION);
    }
    expect(parsePosition('{"side":"left","up":7}')).toEqual({ side: "left", up: 1 });
  });
});
