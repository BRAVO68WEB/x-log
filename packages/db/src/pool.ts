export type PostgresPoolEnv = {
  DATABASE_URL: string;
  DATABASE_POOL_MAX?: number;
  DATABASE_CONNECTION_TIMEOUT_MS?: number;
  DATABASE_STATEMENT_TIMEOUT_MS?: number;
  DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS?: number;
};

export type PostgresPoolConfig = {
  connectionString: string;
  max: number;
  connectionTimeoutMillis: number;
  /** Passed to the Postgres backend on connect. Not a node-pg Pool field. */
  options: string;
};

export function postgresPoolConfig(env: PostgresPoolEnv): PostgresPoolConfig {
  const statement = env.DATABASE_STATEMENT_TIMEOUT_MS ?? 15_000;
  const idleTxn = env.DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS ?? 15_000;
  return {
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX ?? 10,
    connectionTimeoutMillis: env.DATABASE_CONNECTION_TIMEOUT_MS ?? 5_000,
    options: `-c statement_timeout=${statement} -c idle_in_transaction_session_timeout=${idleTxn}`,
  };
}

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return "";
}

function errorCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let i = 0; i < 4 && current && typeof current === "object"; i++) {
    if ("code" in current && typeof (current as { code?: unknown }).code === "string") {
      return (current as { code: string }).code;
    }
    current = "cause" in current ? (current as { cause?: unknown }).cause : null;
  }
  return undefined;
}

/**
 * Acquire timeouts, statement timeouts, and "too many clients" should be 503s,
 * not hung requests or generic 500s.
 */
export function isDatabaseUnavailable(err: unknown): boolean {
  const code = errorCode(err);
  if (code && ["57014", "53300", "57P01", "57P03", "ECONNREFUSED", "ETIMEDOUT", "ECONNRESET"].includes(code)) {
    return true;
  }
  const message = errorText(err);
  return /timeout exceeded when trying to connect|Connection terminated unexpectedly|sorry, too many clients|canceling statement due to statement timeout|idle-in-transaction timeout|query_wait_timeout|the database system is (starting up|shutting down)/i.test(
    message
  );
}
