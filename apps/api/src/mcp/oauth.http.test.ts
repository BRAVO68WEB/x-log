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
  process.env.RATE_LIMIT_ENABLED = "false";
  delete process.env.MCP_OAUTH_ISSUER;
  delete process.env.MCP_OAUTH_RESOURCE;
}

ensureEnv();

const { issueTestMcpAccessToken } = await import("@xlog/libs");
const { createApp } = await import("../app");

const issuer = "https://idp.example";
const resource = "https://xlog.example/mcp";

describe("MCP OAuth resource server", () => {
  const app = createApp({ quiet: true, disableRateLimit: true });

  test("metadata is 404 until OAuth env is configured", async () => {
    delete process.env.MCP_OAUTH_ISSUER;
    delete process.env.MCP_OAUTH_RESOURCE;
    const res = await app.request("/.well-known/oauth-protected-resource");
    expect(res.status).toBe(404);
  });

  test("metadata lists the resource and scopes", async () => {
    process.env.MCP_OAUTH_ISSUER = issuer;
    process.env.MCP_OAUTH_RESOURCE = resource;
    const res = await app.request("/.well-known/oauth-protected-resource/mcp");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      resource: string;
      authorization_servers: string[];
      scopes_supported: string[];
      bearer_methods_supported: string[];
    };
    expect(body.resource).toBe(resource);
    expect(body.authorization_servers).toEqual([issuer]);
    expect(body.scopes_supported).toEqual(["mcp:read", "mcp:write"]);
    expect(body.bearer_methods_supported).toEqual(["header"]);
    expect(JSON.stringify(body)).not.toContain("registration_endpoint");
  });

  test("401 includes a resource metadata challenge", async () => {
    process.env.MCP_OAUTH_ISSUER = issuer;
    process.env.MCP_OAUTH_RESOURCE = resource;
    const res = await app.request("/mcp", { method: "POST" });
    expect(res.status).toBe(401);
    const challenge = res.headers.get("WWW-Authenticate") || "";
    expect(challenge).toContain('resource_metadata="https://xlog.example/.well-known/oauth-protected-resource/mcp"');
    expect(challenge).toContain('error="invalid_token"');
  });

  test("unknown subject is 403 when the database is reachable", async () => {
    process.env.MCP_OAUTH_ISSUER = issuer;
    process.env.MCP_OAUTH_RESOURCE = resource;
    const jwt = await issueTestMcpAccessToken({
      sub: "not-a-local-user",
      scope: "mcp:read mcp:write",
      issuer,
      audience: resource,
    });
    const res = await app.request("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${jwt}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "0" } },
      }),
    });
    if (res.status === 503) {
      console.warn("skip: unknown subject check needs a reachable database");
      return;
    }
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error?: { data?: string } };
    expect(JSON.stringify(body)).toContain("not linked");
    expect(res.headers.get("WWW-Authenticate") || "").toContain("resource_metadata=");
  });
});
