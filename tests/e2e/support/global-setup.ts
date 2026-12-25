import resetTestDatabase from "../../integration/support/global-setup";
import { closeDb, createFixtures } from "./db";

export default async function globalSetup() {
  await resetTestDatabase();
  try {
    await createFixtures();
  } finally {
    await closeDb();
  }
}
