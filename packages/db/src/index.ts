import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import type { Database } from "./schema";
import { getEnv } from "@xlog/config";
import { postgresPoolConfig } from "./pool";

let db: Kysely<Database> | null = null;

export function getDb(): Kysely<Database> {
  if (!db) {
    const env = getEnv();
    const pool = new Pool(postgresPoolConfig(env));
    pool.on("error", (err) => {
      console.error("[db] idle client error", err instanceof Error ? err.message : err);
    });
    const dialect = new PostgresDialect({ pool });

    db = new Kysely<Database>({
      dialect,
    });
  }
  return db;
}

export { isDatabaseUnavailable, postgresPoolConfig } from "./pool";
export type { PostgresPoolConfig, PostgresPoolEnv } from "./pool";

export type { Database, McpKeyScope, NotificationType } from "./schema";
export * from "./instance-settings";
export * from "./primary-user";
