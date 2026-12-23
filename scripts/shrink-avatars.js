/**
 * Script chạy MỘT LẦN: thu nhỏ các ảnh đại diện CŨ đã lưu trong DB
 * (users.avatar_data) về cạnh dài tối đa 384px, định dạng WEBP (lỗi thì JPEG),
 * giống kết quả của form upload mới (components/profile/shrink-avatar-image.ts).
 *
 * Cách chạy:
 *   node scripts/shrink-avatars.js [--dry-run] [--min-kb=150]
 *   npm run shrink-avatars -- --dry-run
 *
 * Lưu ý: dùng hàm nội bộ của Next (next/dist/server/image-optimizer) để xử lý
 * ảnh vì dự án không cài sharp. Khi nâng cấp Next cần chạy thử --dry-run lại.
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const MAX_SIDE = 384;
const QUALITY = 82;
const WEBP = "image/webp";
const JPEG = "image/jpeg";

// Tự động đọc biến môi trường từ .env.local hoặc .env (giống seed-auth-data.js)
function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const fallbackPath = path.resolve(process.cwd(), ".env");
  const target = fs.existsSync(envPath)
    ? envPath
    : fs.existsSync(fallbackPath)
      ? fallbackPath
      : null;

  if (target) {
    const content = fs.readFileSync(target, "utf-8");
    content.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#")) {
        const idx = trimmed.indexOf("=");
        if (idx > 0) {
          const key = trimmed.substring(0, idx).trim();
          const val = trimmed
            .substring(idx + 1)
            .trim()
            .replace(/^['"](.*)['"]$/, "$1");
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    });
  }
}

function createPool() {
  // Giống lib/db/pool.ts: ưu tiên DATABASE_URL, không thì PG*
  const connectionString = process.env.DATABASE_URL;
  return new Pool(
    connectionString
      ? { connectionString }
      : {
          host: process.env.PGHOST || "localhost",
          port: process.env.PGPORT ? parseInt(process.env.PGPORT, 10) : 5432,
          database: process.env.PGDATABASE || "quan_ly_nghi_phep",
          user: process.env.PGUSER || "postgres",
          password: process.env.PGPASSWORD,
        },
  );
}

function parseArgs(argv) {
  const opts = { dryRun: false, minKb: 150 };
  for (const arg of argv) {
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg.startsWith("--min-kb=")) {
      const value = Number(arg.slice("--min-kb=".length));
      if (!Number.isFinite(value) || value < 0) {
        throw new Error(`Giá trị --min-kb không hợp lệ: ${arg}`);
      }
      opts.minKb = value;
    } else {
      throw new Error(`Tham số không hỗ trợ: ${arg}`);
    }
  }
  return opts;
}

function hasSharp() {
  try {
    require.resolve("sharp");
    return true;
  } catch {
    return false;
  }
}

function detectFormat(buffer) {
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return WEBP;
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return JPEG;
  }
  return null;
}

/** Kích thước hiển thị (đã tính xoay EXIF giống cách optimizeImage sẽ xoay). */
function readDisplaySize(buffer) {
  const imageSize = require("next/dist/compiled/image-size");
  const sizeOf = imageSize.default || imageSize;
  const info = sizeOf(buffer);
  if (!info || !info.width || !info.height) {
    throw new Error("Không đọc được kích thước ảnh.");
  }
  // sharp xoay đủ 5–8; squoosh của Next chỉ xoay 6 (90°) và 8 (270°).
  const swapOrientations = hasSharp() ? [5, 6, 7, 8] : [6, 8];
  const swapped = swapOrientations.includes(info.orientation);
  return {
    width: swapped ? info.height : info.width,
    height: swapped ? info.width : info.height,
  };
}

/**
 * Thu nhỏ một ảnh: cạnh dài ≤ 384px, không phóng to ảnh nhỏ.
 * Trả về { buffer, mimeType, width, height } hoặc ném lỗi.
 */
async function shrinkAvatarBuffer(input) {
  const { optimizeImage } = require("next/dist/server/image-optimizer");
  const source = readDisplaySize(input);
  const longest = Math.max(source.width, source.height);
  const scale = Math.min(1, MAX_SIDE / longest);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const resize =
    scale < 1
      ? { width, height } // truyền cả 2 cạnh để ảnh dọc cũng giới hạn theo cạnh dài
      : { width: source.width }; // ảnh nhỏ: giữ nguyên kích thước, chỉ nén lại

  let lastError = null;
  for (const contentType of [WEBP, JPEG]) {
    try {
      const output = await optimizeImage({
        buffer: input,
        contentType,
        quality: QUALITY,
        ...resize,
      });
      if (!Buffer.isBuffer(output) || output === input) {
        throw new Error("optimizeImage không trả về ảnh mới.");
      }
      if (detectFormat(output) !== contentType) {
        throw new Error(`Đầu ra không đúng định dạng ${contentType}.`);
      }
      const result = readDisplaySize(output);
      if (Math.max(result.width, result.height) > Math.min(MAX_SIDE, longest)) {
        throw new Error(
          `Kích thước đầu ra ${result.width}x${result.height} vượt giới hạn.`,
        );
      }
      return {
        buffer: output,
        mimeType: contentType,
        width: result.width,
        height: result.height,
        sourceWidth: source.width,
        sourceHeight: source.height,
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("Không xử lý được ảnh.");
}

const kb = (bytes) => (bytes / 1024).toFixed(1);

/**
 * Xử lý một user. `db` là Pool hoặc Client (để kiểm thử trong transaction).
 * Trả về { status: "updated" | "dry-run" | "skipped", before, after, ... }.
 */
async function processUser(db, userId, { dryRun }) {
  const { rows } = await db.query(
    `SELECT avatar_data, avatar_mime_type FROM users WHERE id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row || !row.avatar_data) {
    return { status: "skipped", reason: "không còn ảnh" };
  }
  const before = row.avatar_data.length;
  const shrunk = await shrinkAvatarBuffer(row.avatar_data);
  const after = shrunk.buffer.length;
  const info = {
    before,
    after,
    mimeBefore: row.avatar_mime_type,
    mimeAfter: shrunk.mimeType,
    size: `${shrunk.sourceWidth}x${shrunk.sourceHeight} -> ${shrunk.width}x${shrunk.height}`,
  };
  if (after >= before) {
    return { ...info, status: "skipped", reason: "ảnh mới không nhỏ hơn" };
  }
  if (dryRun) {
    return { ...info, status: "dry-run" };
  }
  // Không đổi users.updated_at; đổi avatar_updated_at để ETag của /api/profile/avatar thay đổi.
  await db.query(
    `UPDATE users
        SET avatar_data = $2,
            avatar_mime_type = $3,
            avatar_updated_at = NOW()
      WHERE id = $1`,
    [userId, shrunk.buffer, shrunk.mimeType],
  );
  return { ...info, status: "updated" };
}

async function main() {
  loadEnv();
  const opts = parseArgs(process.argv.slice(2));
  const minBytes = Math.floor(opts.minKb * 1024);
  const pool = createPool();

  console.log(
    `--- THU NHỎ ẢNH ĐẠI DIỆN (${opts.dryRun ? "DRY-RUN, không ghi DB" : "GHI DB"}) ---`,
  );
  console.log(
    `Ngưỡng: > ${opts.minKb} KB | cạnh dài ≤ ${MAX_SIDE}px | xử lý ảnh bằng ${hasSharp() ? "sharp" : "squoosh (Next)"}`,
  );

  const totals = { processed: 0, changed: 0, skipped: 0, failed: 0, before: 0, after: 0 };
  try {
    const { rows: ids } = await pool.query(
      `SELECT id FROM users
        WHERE avatar_data IS NOT NULL AND octet_length(avatar_data) > $1
        ORDER BY id`,
      [minBytes],
    );
    console.log(`Tìm thấy ${ids.length} ảnh cần xem xét.`);

    for (const { id } of ids) {
      try {
        const result = await processUser(pool, id, opts);
        totals.processed += 1;
        if (result.status === "skipped") {
          totals.skipped += 1;
          console.log(`- user ${id}: bỏ qua (${result.reason})`);
          continue;
        }
        totals.changed += 1;
        totals.before += result.before;
        totals.after += result.after;
        console.log(
          `- user ${id}: ${kb(result.before)} KB (${result.mimeBefore}) -> ${kb(result.after)} KB (${result.mimeAfter}), ${result.size}${result.status === "dry-run" ? " [dry-run]" : ""}`,
        );
      } catch (error) {
        totals.failed += 1;
        console.error(`- user ${id}: LỖI ${error && error.message ? error.message : error}`);
      }
    }
  } finally {
    await pool.end();
  }

  console.log("--- TỔNG KẾT ---");
  console.log(
    `Đã xét: ${totals.processed} | ${opts.dryRun ? "Sẽ thu nhỏ" : "Đã thu nhỏ"}: ${totals.changed} | Bỏ qua: ${totals.skipped} | Lỗi: ${totals.failed}`,
  );
  console.log(`Dung lượng: ${kb(totals.before)} KB -> ${kb(totals.after)} KB`);
  return totals.failed > 0 ? 1 : 0;
}

module.exports = { shrinkAvatarBuffer, processUser, detectFormat, readDisplaySize };

if (require.main === module) {
  main()
    .then((code) => process.exit(code)) // squoosh giữ worker thread, phải thoát chủ động
    .catch((error) => {
      console.error("Lỗi:", error && error.message ? error.message : error);
      process.exit(1);
    });
}
