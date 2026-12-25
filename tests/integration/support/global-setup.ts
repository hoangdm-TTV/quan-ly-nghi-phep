import { execFileSync } from "node:child_process";
import path from "node:path";
import { Client } from "pg";
import {
  PROJECT_ROOT,
  TEST_DATABASE_MARKER,
  databaseName,
  resolveTestDatabaseUrl,
} from "./test-database";

async function withClient<T>(url: string, fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function createDatabaseIfMissing(url: string) {
  const name = databaseName(url);
  const maintenance = new URL(url);
  maintenance.pathname = "/postgres";
  await withClient(maintenance.toString(), async (client) => {
    const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    // Tên đã được assertSafeTestUrl giới hạn ở [A-Za-z0-9_-].
    if (!found.rowCount) await client.query(`CREATE DATABASE "${name}"`);
  });
}

/** Dựng lại schema từ migrations rồi xoá hết dữ liệu mẫu (000 có danh sách nhân sự thật). */
export default async function globalSetup() {
  const url = resolveTestDatabaseUrl();
  await createDatabaseIfMissing(url);

  await withClient(url, async (client) => {
    const state = await client.query<{ marker: string | null; tables: number }>(
      `SELECT shobj_description(d.oid, 'pg_database') AS marker,
              (SELECT COUNT(*)::int FROM pg_tables
                WHERE schemaname NOT IN ('pg_catalog', 'information_schema')) AS tables
         FROM pg_database d WHERE d.datname = current_database()`,
    );
    const { marker, tables } = state.rows[0];
    if (tables > 0 && marker !== TEST_DATABASE_MARKER) {
      throw new Error(
        `DB "${databaseName(url)}" đã có ${tables} bảng nhưng không phải do test tích hợp tạo: không xoá. ` +
          "Hãy dùng tên DB khác.",
      );
    }
    await client.query(`COMMENT ON DATABASE "${databaseName(url)}" IS '${TEST_DATABASE_MARKER}'`);
    await client.query("DROP SCHEMA public CASCADE");
    await client.query("CREATE SCHEMA public");
  });

  execFileSync(process.execPath, [path.join(PROJECT_ROOT, "scripts/migrate.js")], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: ["ignore", "ignore", "inherit"],
  });

  await withClient(url, async (client) => {
    const tables = await client.query<{ name: string }>(
      `SELECT quote_ident(tablename) AS name FROM pg_tables
        WHERE schemaname = 'public' AND tablename NOT IN ('schema_migrations', 'data_versions')`,
    );
    await client.query(`TRUNCATE ${tables.rows.map((t) => `public.${t.name}`).join(", ")} CASCADE`);
  });
}
