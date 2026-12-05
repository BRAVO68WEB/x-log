import { describe, expect, test } from "bun:test";
import { isDatabaseUnavailable, postgresPoolConfig } from "./pool";

describe("postgresPoolConfig", () => {
  test("applies defaults", () => {
    const config = postgresPoolConfig({ DATABASE_URL: "postgres://localhost/xlog" });
    expect(config.max).toBe(10);
    expect(config.connectionTimeoutMillis).toBe(5000);
    expect(config.options).toContain("statement_timeout=15000");
    expect(config.options).toContain("idle_in_transaction_session_timeout=15000");
  });

  test("reads env overrides", () => {
    const config = postgresPoolConfig({
      DATABASE_URL: "postgres://localhost/xlog",
      DATABASE_POOL_MAX: 4,
      DATABASE_CONNECTION_TIMEOUT_MS: 1500,
      DATABASE_STATEMENT_TIMEOUT_MS: 2000,
      DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS: 3000,
    });
    expect(config.max).toBe(4);
    expect(config.connectionTimeoutMillis).toBe(1500);
    expect(config.options).toBe(
      "-c statement_timeout=2000 -c idle_in_transaction_session_timeout=3000"
    );
  });
});

describe("isDatabaseUnavailable", () => {
  test("maps acquire and statement timeouts", () => {
    expect(isDatabaseUnavailable(Object.assign(new Error("timeout exceeded when trying to connect"), { code: "ECONNREFUSED" }))).toBe(true);
    expect(isDatabaseUnavailable({ code: "57014", message: "canceling statement due to statement timeout" })).toBe(true);
    expect(isDatabaseUnavailable({ code: "53300" })).toBe(true);
    expect(isDatabaseUnavailable(new Error("unique violation"))).toBe(false);
  });
});
