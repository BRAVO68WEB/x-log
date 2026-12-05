/**
 * Streamable HTTP MCP must answer on Bun/Node, where Hono has no ExecutionContext.
 * The production failure was `c.executionCtx` throwing after a successful handshake.
 */
import { Hono, type ExecutionContext } from "hono";
import { describe, expect, test } from "bun:test";
import { handleStatelessMcp } from "./streamable";

const auth = {
  apiKey: "test-key-0123456789",
  actor: { id: "1", username: "tester", role: "admin" as const },
  authType: "instance" as const,
  scopes: ["read_write"],
};

function initializeRequest(): Request {
  return new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "streamable-test", version: "0.0.0" },
      },
    }),
  });
}

describe("stateless MCP streamable HTTP", () => {
  test("initialize succeeds when Hono has no ExecutionContext", async () => {
    const app = new Hono();
    app.all("/mcp", (c) => handleStatelessMcp(c, auth));

    const res = await app.request(initializeRequest());
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      result?: { serverInfo?: { name?: string }; protocolVersion?: string };
    };
    expect(body.result?.serverInfo?.name).toBe("x-log");
    expect(body.result?.protocolVersion).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  test("schedules close with waitUntil when an ExecutionContext is present", async () => {
    const app = new Hono();
    const waited: Promise<unknown>[] = [];
    app.all("/mcp", (c) => handleStatelessMcp(c, auth));

    const executionCtx = {
      waitUntil(promise: Promise<unknown>) {
        waited.push(promise);
      },
      passThroughOnException() {},
      props: {},
    } as ExecutionContext;

    const res = await app.request(initializeRequest(), undefined, {}, executionCtx);
    expect(res.status).toBe(200);
    expect(waited).toHaveLength(1);
    await Promise.all(waited);
  });
});
