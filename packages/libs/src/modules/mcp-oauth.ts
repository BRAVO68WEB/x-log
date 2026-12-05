import { assertPublicUrl, safeFetch } from "@xlog/config";
import {
  createLocalJWKSet,
  createRemoteJWKSet,
  exportJWK,
  generateKeyPair,
  jwtVerify,
  SignJWT,
  type CryptoKey,
  type JWTPayload,
  type JWTVerifyGetKey,
} from "jose";

export const MCP_JWT_ALGS = ["RS256", "RS384", "ES256", "EdDSA"] as const;

export type McpAccessTokenClaims = {
  sub: string;
  iss: string;
  scopes: string[];
};

export type McpOauthConfig = {
  issuer: string;
  resource: string;
};

const discoveryCache = new Map<string, { jwksUri: string; exp: number }>();
let testJwks: JWTVerifyGetKey | null = null;
let testPrivateKey: CryptoKey | null = null;

/** Test hook. Production leaves this unset and loads JWKS from the issuer. */
export function __setMcpOauthJwksForTests(jwks: JWTVerifyGetKey | null): void {
  testJwks = jwks;
  testPrivateKey = null;
  discoveryCache.clear();
}

/** Signs a local RS256 access token and installs the matching JWKS. Tests only. */
export async function issueTestMcpAccessToken(input: {
  sub: string;
  scope?: string;
  issuer: string;
  audience: string;
  exp?: string | number;
}): Promise<string> {
  if (!testPrivateKey || !testJwks) {
    const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
    const jwk = await exportJWK(publicKey);
    jwk.alg = "RS256";
    jwk.kid = "test-key";
    testPrivateKey = privateKey;
    testJwks = createLocalJWKSet({ keys: [jwk] });
  }
  return new SignJWT({ scope: input.scope ?? "mcp:read" })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(input.issuer)
    .setAudience(input.audience)
    .setSubject(input.sub)
    .setExpirationTime(input.exp ?? "10m")
    .sign(testPrivateKey);
}

export function mcpOauthConfigFromEnv(
  env: {
    MCP_OAUTH_ISSUER?: string;
    MCP_OAUTH_RESOURCE?: string;
  } = process.env
): McpOauthConfig | null {
  const issuer = env.MCP_OAUTH_ISSUER?.trim().replace(/\/$/, "");
  const resource = env.MCP_OAUTH_RESOURCE?.trim().replace(/\/$/, "");
  if (!issuer || !resource) return null;
  return { issuer, resource };
}

export function resourceMetadataUrlFromResource(resource: string): string {
  const url = new URL(resource);
  const path = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
  return `${url.origin}/.well-known/oauth-protected-resource${path}`;
}

export function protectedResourceMetadata(config: McpOauthConfig) {
  return {
    resource: config.resource,
    authorization_servers: [config.issuer],
    scopes_supported: ["mcp:read", "mcp:write"],
    bearer_methods_supported: ["header"],
  };
}

export function wwwAuthenticate(opts: {
  metadataUrl: string;
  scope?: string;
  error?: "invalid_token" | "insufficient_scope" | "invalid_request";
  description?: string;
}): string {
  const parts = [`Bearer resource_metadata="${opts.metadataUrl}"`];
  if (opts.scope) parts.push(`scope="${opts.scope}"`);
  if (opts.error) parts.push(`error="${opts.error}"`);
  if (opts.description) {
    parts.push(`error_description="${opts.description.replace(/"/g, "")}"`);
  }
  return parts.join(", ");
}

function scopesFromPayload(payload: JWTPayload): string[] {
  if (typeof payload.scope === "string") {
    return payload.scope.split(/\s+/).filter(Boolean);
  }
  const scp = (payload as { scp?: unknown }).scp;
  if (Array.isArray(scp)) {
    return scp.filter((item): item is string => typeof item === "string" && item.length > 0);
  }
  return [];
}

async function discoverJwksUri(issuer: string): Promise<string> {
  const cached = discoveryCache.get(issuer);
  if (cached && cached.exp > Date.now()) return cached.jwksUri;

  const allowPrivate = process.env.NODE_ENV !== "production";
  const issuerUrl = new URL(issuer);
  const candidates = [
    `${issuer}/.well-known/openid-configuration`,
    `${issuer}/.well-known/oauth-authorization-server`,
  ];
  let lastError = "discovery failed";
  for (const candidate of candidates) {
    try {
      const response = await safeFetch(candidate, {
        allowPrivate,
        followRedirects: false,
        maxBytes: 256 * 1024,
        timeoutMs: 10_000,
      });
      if (!response.ok) {
        lastError = `${candidate} returned ${response.status}`;
        continue;
      }
      const doc = (await response.json()) as { jwks_uri?: unknown; issuer?: unknown };
      if (typeof doc.jwks_uri !== "string") {
        lastError = "discovery document has no jwks_uri";
        continue;
      }
      const jwks = await assertPublicUrl(doc.jwks_uri, { allowPrivate });
      if (jwks.protocol !== "https:" && !allowPrivate) {
        throw new Error("JWKS URI must use https");
      }
      if (jwks.host.toLowerCase() !== issuerUrl.host.toLowerCase()) {
        throw new Error("JWKS host does not match the issuer host");
      }
      discoveryCache.set(issuer, { jwksUri: jwks.href, exp: Date.now() + 10 * 60 * 1000 });
      return jwks.href;
    } catch (err) {
      lastError = err instanceof Error ? err.message : "discovery failed";
    }
  }
  throw new Error(lastError);
}

export async function verifyMcpAccessToken(
  token: string,
  config: McpOauthConfig,
  opts?: { jwks?: JWTVerifyGetKey }
): Promise<McpAccessTokenClaims> {
  const jwks =
    opts?.jwks ??
    testJwks ??
    createRemoteJWKSet(new URL(await discoverJwksUri(config.issuer)));
  const { payload } = await jwtVerify(token, jwks, {
    issuer: config.issuer,
    audience: config.resource,
    algorithms: [...MCP_JWT_ALGS],
    clockTolerance: 60,
  });
  if (!payload.sub) throw new Error("access token is missing sub");
  return {
    sub: payload.sub,
    iss: String(payload.iss || config.issuer),
    scopes: scopesFromPayload(payload),
  };
}

export function looksLikeJwt(token: string): boolean {
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
}
