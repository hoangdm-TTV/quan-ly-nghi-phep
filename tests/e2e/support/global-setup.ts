import { closeDb, createFixtures } from "./db";

export default async function globalSetup() {
  try {
    await createFixtures();
  } finally {
    await closeDb();
  }
}
