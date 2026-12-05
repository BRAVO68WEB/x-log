import { describe, expect, test } from "bun:test";
import { workerHealthPort, workerHealthStatus } from "./health";

describe("worker health", () => {
  test("GET /health and / are ok", () => {
    expect(workerHealthStatus("GET", "/health")).toBe(200);
    expect(workerHealthStatus("GET", "/")).toBe(200);
    expect(workerHealthStatus("GET", "/health?ready=1")).toBe(200);
  });

  test("other methods and paths are not found", () => {
    expect(workerHealthStatus("POST", "/health")).toBe(404);
    expect(workerHealthStatus("GET", "/nope")).toBe(404);
  });

  test("the listener stays off unless WORKER_HEALTH_PORT is set", () => {
    expect(workerHealthPort({})).toBeNull();
    expect(workerHealthPort({ WORKER_HEALTH_PORT: "8081" })).toBe(8081);
    expect(() => workerHealthPort({ WORKER_HEALTH_PORT: "0" })).toThrow(/TCP port/);
    expect(() => workerHealthPort({ WORKER_HEALTH_PORT: "nope" })).toThrow(/TCP port/);
  });
});
