import { setTimeout as wait } from "node:timers/promises";
import { createDatabase } from "../src/index";
import { clinicUrl, platformUrl } from "./config";

/** The pooler needs a few seconds after `db:start` or `db:reset`. */
export default async function setup() {
  const db = createDatabase({ clinicUrl, platformUrl });
  try {
    for (let attempt = 0; attempt < 30; attempt++) {
      if (await db.isReachable()) return;
      await wait(1000);
    }
    throw new Error("Database not reachable. Run `pnpm db:start` first; the tests need a real Postgres.");
  } finally {
    await db.close();
  }
}
