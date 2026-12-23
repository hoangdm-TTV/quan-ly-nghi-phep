import { cleanupFixtures, closeDb } from "./db";

export default async function globalTeardown() {
  // E2E_KEEP_DATA=1: giữ lại dữ liệu mẫu để xem khi debug.
  if (process.env.E2E_KEEP_DATA === "1") return;
  try {
    await cleanupFixtures();
  } finally {
    await closeDb();
  }
}
