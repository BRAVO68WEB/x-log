import { timingSafeEqual } from "crypto";
import { Context, Next } from "hono";
import { getDb } from "@xlog/db";
import {
  looksLikeJwt,
  mcpOauthConfigFromEnv,
  resourceMetadataUrlFromResource,
  verifyMcpAccessToken,
  wwwAuthenticate,
} from "@xlog/libs";
import {
  getMcpApiKey,
  isMcpEnabled,
  resolveMcpActor,
  type McpActor,
  type McpAuthType,
} from "../mcp/context";

function instanceKeyMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface MCPAuthContext {
  apiKey: string;
  actor: McpActor;
  authType: McpAuthType;
  scopes: string[];
}

declare module "hono" {
  interface ContextVariableMap {
    mcpAuth?: MCPAuthContext;
  }
}

export function mcpResourceMetadataUrl(): string {
  const config = mcpOauthConfigFromEnv();
  if (!config) return "/.well-known/oauth-protected-resource/mcp";
  return resourceMetadataUrlFromResource(config.resource);
}

export function mcpChallengeHeader(opts: {
  error: "invalid_token" | "insufficient_scope" | "invalid_request";
  description: string;
  scope?: string;
}): string {
  return wwwAuthenticate({
    metadataUrl: mcpResourceMetadataUrl(),
    error: opts.error,
    description: opts.description,
    scope: opts.scope ?? "mcp:read mcp:write",
  });
}

function unauthorized(c: Context, data: string) {
  return c.json(
    {
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "Unauthorized",
        data,
      },
      id: null,
    },
    401,
    { "WWW-Authenticate": mcpChallengeHeader({ error: "invalid_token", description: data }) }
  );
}

function forbidden(c: Context, message: string, description: string) {
  return c.json(
    {
      jsonrpc: "2.0",
      error: {
        code: -32003,
        message,
        data: description,
      },
      id: null,
    },
    403,
    {
      "WWW-Authenticate": mcpChallengeHeader({
        error: "invalid_token",
        description,
      }),
    }
  );
}

/**
 * MCP Authentication Middleware.
 * Bearer token is an instance key, a per-user `xlog_mcp_` key, or (when
 * MCP_OAUTH_ISSUER and MCP_OAUTH_RESOURCE are set) an OIDC access token.
 * SESSION_SECRET is never an MCP credential.
 */
export async function mcpAuthMiddleware(c: Context, next: Next) {
  if (!isMcpEnabled()) {
    return unauthorized(c, "MCP server is disabled");
  }

  const authHeader = c.req.header("Authorization");
  let apiKey: string | undefined;

  if (authHeader?.startsWith("Bearer ")) {
    apiKey = authHeader.slice(7).trim();
  } else if (authHeader?.startsWith("mcp-key ")) {
    apiKey = authHeader.slice(8).trim();
  }

  if (!apiKey) {
    return unauthorized(
      c,
      "API key required. Provide Authorization: Bearer <key> (instance MCP_API_KEY, user MCP key, or OAuth access token)"
    );
  }

  const instanceKey = getMcpApiKey();
  if (instanceKey && instanceKeyMatches(apiKey, instanceKey)) {
    const actor = await resolveMcpActor();
    if (!actor) {
      return c.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32002,
            message: "Misconfigured",
            data: "No MCP actor user found. Set MCP_ACTOR_USERNAME or create an admin user.",
          },
          id: null,
        },
        503
      );
    }
    c.set("mcpAuth", { apiKey, actor, authType: "instance", scopes: ["read_write"] });
    await next();
    return;
  }

  if (apiKey.startsWith("xlog_mcp_")) {
    try {
      const { resolveActorFromUserKey } = await import("../lib/mcp-keys");
      const resolved = await resolveActorFromUserKey(apiKey);
      if (resolved) {
        c.set("mcpAuth", {
          apiKey,
          actor: resolved.actor,
          authType: "user_key",
          scopes: [resolved.scopes],
        });
        await next();
        return;
      }
    } catch (err) {
      console.warn("[MCP Auth] user key lookup failed:", err);
    }
    return unauthorized(c, "Invalid API key");
  }

  const oauth = mcpOauthConfigFromEnv();
  if (oauth && looksLikeJwt(apiKey)) {
    let claims;
    try {
      claims = await verifyMcpAccessToken(apiKey, oauth);
    } catch (err) {
      const description = err instanceof Error ? err.message : "invalid token";
      return unauthorized(c, description);
    }
    const actor = await actorForOauthSubject(claims.iss, claims.sub);
    if (!actor) {
      return forbidden(
        c,
        "Forbidden",
        "OIDC subject is not linked to a local user"
      );
    }
    c.set("mcpAuth", {
      apiKey: "oauth",
      actor,
      authType: "oauth",
      scopes: claims.scopes,
    });
    await next();
    return;
  }

  return unauthorized(c, "Invalid API key");
}

async function actorForOauthSubject(issuer: string, sub: string): Promise<McpActor | null> {
  let host = "";
  try {
    host = new URL(issuer).hostname;
  } catch {
    host = "";
  }
  const providers = [...new Set([issuer, host].filter(Boolean))];
  const db = getDb();
  const row = await db
    .selectFrom("oidc_accounts")
    .innerJoin("users", "users.id", "oidc_accounts.user_id")
    .select(["users.id", "users.username", "users.role", "users.is_active"])
    .where("oidc_accounts.provider_account_id", "=", sub)
    .where("oidc_accounts.provider", "in", providers)
    .executeTakeFirst();
  if (!row || row.is_active === false) return null;
  return { id: row.id, username: row.username, role: row.role };
}

export async function requireMCPAuth(c: Context, next: Next) {
  const auth = c.get("mcpAuth");
  if (!auth) {
    return unauthorized(c, "MCP authentication required");
  }
  await next();
}

/** Extract Bearer token without full middleware (for streamable checks). */
export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader?.startsWith("Bearer ")) return null;
  return authHeader.slice(7).trim() || null;
}
