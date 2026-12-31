/** Lệnh thu nhỏ ảnh lúc về cũ (scripts/shrink-return-photos.js), chạy đúng như trên máy chủ. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pool } from "@/lib/db/pool";
import { photoToStore } from "@/lib/out-office/shrink-photo";
import { phonePhoto } from "../support/phone-photo";
import { PROJECT_ROOT } from "./support/test-database";
import { PNG_BYTES, createWorld, newOutOffice, snapshot } from "./support/world";

const SCRIPT = path.join(PROJECT_ROOT, "scripts/shrink-return-photos.js");
const TAKEN_AT = new Date("2026-12-20T14:05:30+07:00");

function run(...args: string[]) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { status, output: stdout + stderr };
}
const newReturned = (bytes: Buffer, type: string, extra: Record<string, unknown> = {}) =>
  newOutOffice("staffA", {
    status: "COMPLETED", return_method: "PHOTO", actual_return_at: TAKEN_AT, updated_at: TAKEN_AT,
    return_photo_data: bytes, return_photo_type: type, return_photo_taken_at: TAKEN_AT, return_photo_time_source: "EXIF",
    ...extra,
  });
const row = async (id: string) => (await snapshot("out_office_requests", id)).row;
const photo = async (id: string) =>
  (await pool.query("SELECT return_photo_data AS bytes, return_photo_type AS type FROM out_office_requests WHERE id = $1", [id])).rows[0];

let original: Buffer;
beforeAll(async () => {
  await createWorld();
  original = await phonePhoto(TAKEN_AT).toBuffer();
});
afterAll(() => pool.end());
beforeEach(() => pool.query("DELETE FROM out_office_requests"));

describe("lệnh thu nhỏ ảnh lúc về cũ", () => {
  it("chạy thử chỉ in kết quả, không ghi gì", async () => {
    const id = await newReturned(original, "image/jpeg");
    const before = await row(id);
    const { status, output } = run("--dry-run");
    expect(output).toContain("Sẽ thu nhỏ 1 ảnh");
    expect(status).toBe(0);
    expect(await row(id)).toEqual(before);
  });

  it("thu nhỏ y như ảnh mới gửi lên, không đổi gì khác trong đơn; chạy lại thì bỏ qua", async () => {
    const id = await newReturned(original, "image/jpeg");
    const before = await row(id);
    expect(run()).toMatchObject({ status: 0, output: expect.stringContaining("Đã thu nhỏ 1 ảnh") });

    const expected = await photoToStore({ bytes: original, type: "image/jpeg", takenAt: TAKEN_AT, timeSource: "EXIF" });
    expect(await photo(id)).toEqual(expected);
    const after = await row(id);
    expect({ ...after, return_photo_data: null }).toEqual({ ...before, return_photo_data: null });

    expect(run().output).toContain("Đã thu nhỏ 0 ảnh");
    expect(await row(id)).toEqual(after);
  });

  it("PNG đọc được giờ in trên ảnh thì đổi sang JPEG; ảnh chưa đọc được giờ thì giữ bản gốc", async () => {
    const png = await phonePhoto(TAKEN_AT).png({ compressionLevel: 1 }).toBuffer();
    const readable = await newReturned(png, "image/png", { return_photo_time_source: "WATERMARK" });
    const unreadable = await newReturned(png, "image/png", { return_photo_taken_at: null, return_photo_time_source: null });
    expect(run().output).toContain("1 ảnh chưa đọc được giờ chụp");
    expect((await photo(readable)).type).toBe("image/jpeg");
    expect(await photo(unreadable)).toEqual({ bytes: png, type: "image/png" });
  });

  it("một ảnh hỏng thì giữ nguyên, vẫn làm các ảnh khác và báo lỗi", async () => {
    const broken = await newReturned(PNG_BYTES, "image/png");
    const good = await newReturned(original, "image/jpeg", { actual_return_at: new Date() });
    const { status, output } = run();
    expect(status).toBe(1);
    expect(output).toContain("LỖI, giữ ảnh gốc");
    expect(await photo(broken)).toEqual({ bytes: PNG_BYTES, type: "image/png" });
    expect((await photo(good)).bytes.length).toBeLessThan(original.length / 2);
  });

  it("gõ sai tham số thì dừng, không ghi gì", async () => {
    const id = await newReturned(original, "image/jpeg");
    const before = await row(id);
    const { status, output } = run("--dryrun");
    expect(status).toBe(1);
    expect(output).toContain("Tham số không hỗ trợ: --dryrun");
    expect(await row(id)).toEqual(before);
  });
});
