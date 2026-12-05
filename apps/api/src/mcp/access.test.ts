import { describe, expect, test } from "bun:test";

function ensureEnv() {
  process.env.NODE_ENV ??= "test";
  process.env.DATABASE_URL ??= "postgres://xlog:xlogpass@localhost:5432/xlog";
  process.env.REDIS_URL ??= "redis://localhost:6379";
  process.env.INSTANCE_DOMAIN ??= "localhost";
  process.env.SESSION_SECRET ??= "test-session-secret-at-least-32-characters-long";
  process.env.OIDC_CLIENT_ID ??= "test-client";
  process.env.OIDC_CLIENT_SECRET ??= "test-secret";
  process.env.OIDC_REDIRECT_URI ??= "http://localhost:4000/auth/oidc/callback";
  process.env.OIDC_DISCOVERY_URL ??= "http://localhost/.well-known/openid-configuration";
}
ensureEnv();

const { mcpToolScopeDecision } = await import("./access");
const { callMcpTool } = await import("./tools");

const actor = { id: "1", username: "ada", role: "admin" };

describe("mcpToolScopeDecision", () => {
  test("read keys cannot call write tools", () => {
    expect(
      mcpToolScopeDecision("create_post", { authType: "user_key", scopes: ["read"] })
    ).toEqual({ ok: false, required: "write" });
    expect(mcpToolScopeDecision("list_drafts", { authType: "user_key", scopes: ["read"] })).toEqual({
      ok: true,
    });
  });

  test("write keys can read and write", () => {
    expect(mcpToolScopeDecision("get_post", { authType: "user_key", scopes: ["write"] })).toEqual({
      ok: true,
    });
    expect(
      mcpToolScopeDecision("publish_post", { authType: "instance", scopes: ["read_write"] })
    ).toEqual({ ok: true });
  });

  test("oauth tokens need mcp:read or mcp:write", () => {
    expect(
      mcpToolScopeDecision("delete_post", { authType: "oauth", scopes: ["mcp:read"] })
    ).toEqual({ ok: false, required: "mcp:write" });
    expect(mcpToolScopeDecision("search", { authType: "oauth", scopes: ["mcp:read"] })).toEqual({
      ok: true,
    });
    expect(mcpToolScopeDecision("nope", { authType: "oauth", scopes: ["mcp:write"] })).toEqual({
      ok: false,
      unknown: true,
    });
  });

  test("missing scopes fail closed", () => {
    expect(mcpToolScopeDecision("create_post", { authType: "user_key", scopes: [] })).toEqual({
      ok: false,
      required: "write",
    });
  });
});

describe("callMcpTool scope gate", () => {
  test("returns insufficient_scope before the handler", async () => {
    const result = await callMcpTool("create_post", { title: "x", content_markdown: "y" }, {
      actor,
      apiKey: "xlog_mcp_test",
      authType: "user_key",
      scopes: ["read"],
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("insufficient_scope");
  });

  test("unknown tools are not reported as a scope error", async () => {
    const result = await callMcpTool("nope", {}, {
      actor,
      apiKey: "k",
      authType: "user_key",
      scopes: [],
    });
    expect(result.content[0]?.text).toContain("Unknown tool");
    expect(result.content[0]?.text).not.toContain("insufficient_scope");
  });
});
