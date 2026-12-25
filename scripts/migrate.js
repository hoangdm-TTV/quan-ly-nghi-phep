/**
 * Chạy các file migrations/*.sql chưa áp dụng, mỗi file trong một transaction.
 *
 *   node scripts/migrate.js                  Chạy các file chưa áp dụng.
 *   node scripts/migrate.js --baseline       Đánh dấu MỌI file hiện có là đã chạy, không thực thi.
 *   node scripts/migrate.js --baseline=018   Như trên, nhưng chỉ tới hết file 018 (file sau vẫn chờ chạy).
 *
 * Thứ tự chạy = thứ tự tên file. Hai file cùng số 006 vì vậy chạy theo thứ tự:
 *   1. 006_admin_workflow_permissions.sql (cần bảng request_signatures của 004)
 *   2. 006_leave_contact_phone.sql        (độc lập)
 * Không có file 008. KHÔNG đổi tên file cũ: tên file là khoá trong schema_migrations.
 */
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

const ROOT = path.resolve(__dirname, "..");
const MIGRATIONS_DIR = path.join(ROOT, "migrations");
const LOCK_KEY = 728190019; // số bất kỳ, chỉ cần cố định để hai lần chạy không chồng nhau

/** Biến môi trường sẵn có > .env.local > .env. */
function loadEnv() {
  for (const name of [".env.local", ".env"]) {
    const file = path.join(ROOT, name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      const index = trimmed.indexOf("=");
      if (!trimmed || trimmed.startsWith("#") || index <= 0) continue;
      const key = trimmed.slice(0, index).trim();
      process.env[key] ??= trimmed
        .slice(index + 1)
        .trim()
        .replace(/^['"](.*)['"]$/, "$1");
    }
  }
}

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  return new Client(
    connectionString
      ? { connectionString }
      : {
          host: process.env.PGHOST || "localhost",
          port: Number(process.env.PGPORT || 5432),
          database: process.env.PGDATABASE || "quan_ly_nghi_phep",
          user: process.env.PGUSER || "postgres",
          password: process.env.PGPASSWORD,
        },
  );
}

function listMigrations() {
  // sort() mặc định so theo mã ký tự, không phụ thuộc ngôn ngữ của máy.
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{3}_.+\.sql$/.test(name))
    .sort();
}

/**
 * Bỏ dòng "BEGIN;" / "COMMIT;" của file (giữ nguyên số dòng) để cả file và dòng ghi vào
 * schema_migrations nằm chung transaction do runner mở. BEGIN trong khối DO/hàm không có
 * dấu ";" nên không bị ảnh hưởng.
 */
function readMigration(file) {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").replace(/^\uFEFF/, "");
  const count = (pattern) => (sql.match(pattern) || []).length;
  const begins = count(/^BEGIN;[ \t]*\r?$/gm);
  const commits = count(/^COMMIT;[ \t]*\r?$/gm);
  if (begins !== commits || begins > 1) {
    throw new Error(`${file}: chỉ được có tối đa một cặp BEGIN; / COMMIT; (đang có ${begins}/${commits}).`);
  }
  return sql.replace(/^(BEGIN|COMMIT);[ \t]*(\r?)$/gm, "$2");
}

/** Trả về chỉ số file cuối cùng được baseline. */
function resolveBaseline(files, target) {
  if (target === null) return files.length - 1;
  const matches = files.filter((file) => file === target || file.startsWith(`${target}_`));
  if (matches.length !== 1) {
    throw new Error(
      matches.length === 0
        ? `Không tìm thấy migration "${target}".`
        : `"${target}" khớp nhiều file, hãy ghi đủ tên: ${matches.join(", ")}`,
    );
  }
  return files.indexOf(matches[0]);
}

function parseArgs(args) {
  if (args.length === 0) return { baseline: false, target: null };
  const match = args.length === 1 && /^--baseline(?:=(.+))?$/.exec(args[0]);
  if (!match) {
    throw new Error("Tham số không hợp lệ. Dùng: node scripts/migrate.js [--baseline | --baseline=<số hoặc tên file>]");
  }
  return { baseline: true, target: match[1] ?? null };
}

async function applyMigration(file) {
  const sql = readMigration(file);
  // Kết nối riêng cho từng file: 000 đổi search_path, row_security... của phiên.
  const client = createClient();
  client.on("error", () => {}); // lỗi mất kết nối đã được báo qua câu lệnh đang chạy
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("INSERT INTO public.schema_migrations (version, applied_at) VALUES ($1, now())", [file]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    const line = error.position ? `:${sql.slice(0, Number(error.position)).split("\n").length}` : "";
    throw new Error(`${file}${line}: ${error.message} (file này đã được ROLLBACK)`);
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  const { baseline, target } = parseArgs(process.argv.slice(2));
  const files = listMigrations();
  const baselineEnd = baseline ? resolveBaseline(files, target) : -1;

  loadEnv();
  const control = createClient();
  control.on("error", () => {});
  await control.connect();
  try {
    console.log(`Database: ${control.database} @ ${control.host}:${control.port}`);
    const lock = await control.query("SELECT pg_try_advisory_lock($1) AS locked", [LOCK_KEY]);
    if (!lock.rows[0].locked) throw new Error("Đang có một lần migrate khác chạy trên database này.");

    const state = await control.query(
      `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS tracked,
              to_regclass('public.users') IS NOT NULL AS initialized`,
    );
    const { tracked, initialized } = state.rows[0];
    const applied = new Set(
      tracked ? (await control.query("SELECT version FROM public.schema_migrations")).rows.map((r) => r.version) : [],
    );

    if (baseline && !initialized) {
      throw new Error("Database chưa có schema; không baseline. Chạy node scripts/migrate.js để khởi tạo.");
    }
    if (!baseline && initialized && applied.size === 0) {
      throw new Error(
        "Database đã có schema nhưng chưa được theo dõi migration. Hãy baseline trước, xem README " +
          '("Database đang chạy"). Chưa có gì được thực thi.',
      );
    }

    await control.query(
      `CREATE TABLE IF NOT EXISTS public.schema_migrations (
         version text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );

    const candidates = baseline ? files.slice(0, baselineEnd + 1) : files;
    const pending = candidates.filter((file) => !applied.has(file));

    if (baseline) {
      await control.query(
        "INSERT INTO public.schema_migrations (version) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING",
        [pending],
      );
      pending.forEach((file) => console.log(`= ${file} (đánh dấu đã chạy, KHÔNG thực thi)`));
      const waiting = files.slice(baselineEnd + 1).filter((file) => !applied.has(file));
      console.log(`Đã baseline ${pending.length} file; còn ${waiting.length} file chờ chạy.`);
      return;
    }

    for (const file of pending) {
      await applyMigration(file);
      console.log(`✓ ${file}`);
    }
    console.log(pending.length ? `Đã áp dụng ${pending.length} file.` : "Không có migration mới.");
  } finally {
    await control.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(`Lỗi migrate: ${error.message || error.code || error}`);
  process.exitCode = 1;
});
