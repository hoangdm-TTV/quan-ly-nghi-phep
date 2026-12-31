import exifr from "exifr";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readPhotoTakenAt } from "@/lib/out-office/return-photo";
import { phonePhoto } from "../support/phone-photo";

vi.mock("server-only", () => ({}));

import { photoToStore } from "@/lib/out-office/shrink-photo";

const TAKEN_AT = new Date("2026-12-31T09:15:20+07:00");
const store = (bytes: Buffer, type: "image/jpeg" | "image/png", takenAt: Date | null = TAKEN_AT) =>
  photoToStore({ bytes, type, takenAt, timeSource: takenAt && "EXIF" });

describe("thu nhỏ ảnh lúc về", { timeout: 20_000 }, () => {
  afterEach(() => vi.restoreAllMocks());

  it("nhẹ hơn nhiều, vẫn còn giờ chụp và vị trí trong tệp, ảnh dựng đúng chiều", async () => {
    // Điện thoại cầm dọc ghi ảnh nằm ngang kèm "xoay 90 độ" (orientation 6).
    const original = await phonePhoto(TAKEN_AT).withMetadata({ orientation: 6 }).toBuffer();
    const stored = await store(original, "image/jpeg");

    expect(stored.type).toBe("image/jpeg");
    expect(stored.bytes.length).toBeLessThan(original.length / 2);
    expect(await readPhotoTakenAt(stored.bytes)).toEqual(TAKEN_AT);
    expect(await exifr.gps(stored.bytes)).toMatchObject({ latitude: expect.closeTo(21.0167, 3), longitude: expect.closeTo(105.85, 3) });
    const { width, height, orientation = 1 } = await sharp(stored.bytes).metadata();
    expect({ width, height, orientation }).toEqual({ width: 960, height: 1280, orientation: 1 });
  });

  it("PNG lưu thành JPEG, phần trong suốt thành nền trắng", async () => {
    const original = await phonePhoto(TAKEN_AT).composite([{
      input: { create: { width: 400, height: 400, channels: 4, background: "#fff" } }, gravity: "northwest", blend: "dest-out",
    }]).png({ compressionLevel: 1 }).toBuffer();
    const stored = await store(original, "image/png");

    expect(stored.type).toBe("image/jpeg");
    expect(stored.bytes.length).toBeLessThan(original.length / 2);
    const corner = await sharp(stored.bytes).extract({ left: 20, top: 20, width: 100, height: 100 }).raw().toBuffer();
    expect(Math.min(...corner)).toBeGreaterThan(250);
  });

  it("không đọc được giờ chụp thì giữ ảnh gốc để người kiểm tra xem", async () => {
    const original = await phonePhoto(TAKEN_AT).toBuffer();
    expect(await store(original, "image/jpeg", null)).toEqual({ bytes: original, type: "image/jpeg" });
  });

  it("ảnh vốn đã nhẹ thì giữ nguyên", async () => {
    const original = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#888" } }).png().toBuffer();
    expect(await store(original, "image/png")).toEqual({ bytes: original, type: "image/png" });
  });

  it("ảnh hỏng không thu nhỏ được thì giữ nguyên và ghi log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const original = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    expect(await store(original, "image/jpeg")).toEqual({ bytes: original, type: "image/jpeg" });
    expect(log).toHaveBeenCalledWith("[Shrink Photo Error]", expect.any(String));
  });
});
