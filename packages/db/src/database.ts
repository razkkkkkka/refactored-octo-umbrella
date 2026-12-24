import { Kysely, PostgresDialect, sql, type Transaction } from "kysely";
import pg from "pg";
import { connection } from "./connection";
import type { DB } from "./schema.generated";

export type Tx = Transaction<DB>;

/** Who is acting. Build this only from a session token whose signature has been verified. */
export interface Identity {
  userId: string;
  /** aal2 once the person has passed two-factor authentication in this session. */
  aal: "aal1" | "aal2";
  requestId?: string;
}

export interface Database {
  /** Runs in one transaction, as this person, limited to what row level security lets them reach. */
  withUser<T>(identity: Identity, work: (tx: Tx) => Promise<T>): Promise<T>;
  /** Super Admin mode. Sees organization totals and platform tables; has no access to clinic records. */
  withPlatform<T>(identity: Identity, work: (tx: Tx) => Promise<T>): Promise<T>;
  isReachable(): Promise<boolean>;
  close(): Promise<void>;
}

export function createDatabase(config: { clinicUrl: string; platformUrl: string; maxConnections?: number }): Database {
  const connect = (address: string) => {
    const pool = new pg.Pool({ ...connection(address), max: config.maxConnections ?? 5, connectionTimeoutMillis: 5_000 });
    // Without a listener, a dropped idle connection would crash the process. The pool replaces it.
    pool.on("error", () => undefined);
    // The same for a connection in use. Its running query still fails and reports the problem.
    pool.on("connect", (client) => client.on("error", () => undefined));
    return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
  };
  const clinic = connect(config.clinicUrl);
  const platform = connect(config.platformUrl);

  const run = <T>(db: Kysely<DB>, role: "authenticated" | "platform_app", identity: Identity, work: (tx: Tx) => Promise<T>) =>
    db.transaction().execute(async (tx) => {
      const claims = JSON.stringify({ sub: identity.userId, aal: identity.aal, role });
      // The final `true` limits each setting to this transaction, so a pooled connection carries nothing over.
      await sql`select set_config('role', ${role}, true),
                       set_config('request.jwt.claims', ${claims}, true),
                       set_config('app.request_id', ${identity.requestId ?? ""}, true)`.execute(tx);
      return work(tx);
    });

  return {
    withUser: (identity, work) => run(clinic, "authenticated", identity, work),
    withPlatform: (identity, work) => run(platform, "platform_app", identity, work),
    async isReachable() {
      try {
        await sql`select 1`.execute(clinic);
        return true;
      } catch {
        return false;
      }
    },
    async close() {
      await Promise.all([clinic.destroy(), platform.destroy()]);
    },
  };
}
