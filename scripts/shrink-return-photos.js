/**
 * Script chạy MỘT LẦN: thu nhỏ các ảnh Timemark lúc về CŨ đã lưu trong DB (out_office_requests.return_photo_data),
 * giống ảnh mới gửi lên (lib/out-office/shrink-photo.ts). Giờ chụp trong tệp và các cột khác của đơn giữ nguyên.
 *
 * Ghi đè ảnh gốc: sau đó ảnh gốc chỉ còn trong các bản sao lưu cũ. Trên VPS, trong thư mục app:
 *   docker compose run --rm backup
 *   docker compose exec app node scripts/shrink-return-photos.js --dry-run   (chỉ in kết quả, không ghi)
 *   docker compose exec app node scripts/shrink-return-photos.js
 *
 * Chạy lại không sao: ảnh đã thu nhỏ thì bỏ qua.
 */
const fs = require("fs");
const exifr = require("exifr");
const { Pool } = require("pg");
const sharp = require("sharp");

const MAX_SIDE = 1280;
const QUALITY = 75;
/** Nén lại ảnh đã thu nhỏ chỉ bớt vài phần trăm mà mờ thêm, nên phải nhẹ đi ít nhất 20% mới thay. */
const MAX_RATIO = 0.8;
const TIME_TAGS = ["DateTimeOriginal", "CreateDate", "OffsetTimeOriginal", "OffsetTime"];

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

async function readTimes(bytes) {
  const exif = await exifr.parse(bytes, { pick: TIME_TAGS, reviveValues: false });
  return TIME_TAGS.map((tag) => exif?.[tag] ?? "").join("|");
}

/** Ảnh thu nhỏ, hoặc null khi ảnh đã nhẹ sẵn. */
async function shrink(bytes) {
  const small = await sharp(bytes)
    .autoOrient()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fff" })
    .keepExif()
    .jpeg({ quality: QUALITY, mozjpeg: true })
    .toBuffer();
  if (small.length > bytes.length * MAX_RATIO) return null;
  if ((await readTimes(small)) !== (await readTimes(bytes))) throw new Error("giờ chụp trong tệp bị đổi");
  return small;
}

async function shrinkAll(pool, dryRun) {
  const { rows } = await pool.query(
    `SELECT id, return_photo_taken_at IS NOT NULL AS has_time
       FROM out_office_requests
      WHERE return_photo_data IS NOT NULL
      ORDER BY actual_return_at`,
  );
  // Chưa đọc được giờ chụp thì giữ ảnh gốc cho người kiểm tra, như ảnh mới.
  const ids = rows.filter((row) => row.has_time).map((row) => row.id);
  const total = { shrunk: 0, before: 0, after: 0, light: 0, failed: 0 };
  console.log(`${dryRun ? "CHẠY THỬ, không ghi gì. " : ""}Có ${rows.length} ảnh lúc về.`);

  for (const id of ids) {
    const label = `- Đơn ${id.slice(0, 8)}:`;
    try {
      const photo = await pool.query("SELECT return_photo_data AS bytes FROM out_office_requests WHERE id = $1", [id]);
      const { bytes } = photo.rows[0];
      const small = await shrink(bytes);
      if (!small) {
        total.light += 1;
        continue;
      }
      if (!dryRun) {
        await pool.query(
          "UPDATE out_office_requests SET return_photo_data = $2, return_photo_type = 'image/jpeg' WHERE id = $1",
          [id, small],
        );
      }
      total.shrunk += 1;
      total.before += bytes.length;
      total.after += small.length;
      console.log(`${label} ${mb(bytes.length)} -> ${mb(small.length)}`);
    } catch (error) {
      total.failed += 1;
      console.error(`${label} LỖI, giữ ảnh gốc (${error.message})`);
    }
  }

  console.log(`${dryRun ? "Sẽ thu nhỏ" : "Đã thu nhỏ"} ${total.shrunk} ảnh: ${mb(total.before)} -> ${mb(total.after)}.`);
  console.log(
    `Giữ nguyên: ${total.light} ảnh đã nhẹ sẵn, ${rows.length - ids.length} ảnh chưa đọc được giờ chụp, ${total.failed} ảnh lỗi.`,
  );
  return total.failed ? 1 : 0;
}

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== "--dry-run");
  if (unknown.length) throw new Error(`Tham số không hỗ trợ: ${unknown.join(" ")}`);
  for (const file of [".env.local", ".env"]) {
    if (fs.existsSync(file)) process.loadEnvFile(file);
  }
  // Trong Docker, DATABASE_URL để trống: pg tự dùng các biến PG*.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL || undefined });
  try {
    process.exitCode = await shrinkAll(pool, args.includes("--dry-run"));
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Lỗi:", error.message);
  process.exitCode = 1;
});
