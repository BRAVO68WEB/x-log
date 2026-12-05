import { describe, expect, test } from "bun:test";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import {
  __setMcpOauthJwksForTests,
  mcpOauthConfigFromEnv,
  protectedResourceMetadata,
  resourceMetadataUrlFromResource,
  verifyMcpAccessToken,
  wwwAuthenticate,
} from "./mcp-oauth";

const issuer = "https://idp.example";
const resource = "https://xlog.example/mcp";

async function signer() {
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  const jwk = await exportJWK(publicKey);
  jwk.alg = "RS256";
  jwk.kid = "test-key";
  const jwks = createLocalJWKSet({ keys: [jwk] });
  __setMcpOauthJwksForTests(jwks);
  return privateKey;
}

async function token(
  privateKey: CryptoKey,
  claims: Record<string, unknown>,
  opts?: { issuer?: string; audience?: string; exp?: string | number }
) {
  let jwt = new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(opts?.issuer ?? issuer)
    .setAudience(opts?.audience ?? resource)
    .setSubject(String(claims.sub ?? "user-1"));
  jwt = jwt.setExpirationTime(opts?.exp ?? "10m");
  return jwt.sign(privateKey);
}

describe("MCP protected resource metadata", () => {
  test("lists the resource, authorization server, and scopes", () => {
    expect(resourceMetadataUrlFromResource(resource)).toBe(
      "https://xlog.example/.well-known/oauth-protected-resource/mcp"
    );
    expect(protectedResourceMetadata({ issuer, resource })).toEqual({
      resource,
      authorization_servers: [issuer],
      scopes_supported: ["mcp:read", "mcp:write"],
      bearer_methods_supported: ["header"],
    });
    expect(mcpOauthConfigFromEnv({})).toBeNull();
    expect(
      wwwAuthenticate({
        metadataUrl: resourceMetadataUrlFromResource(resource),
        error: "insufficient_scope",
        scope: "mcp:write",
      })
    ).toContain('error="insufficient_scope"');
  });
});

describe("verifyMcpAccessToken", () => {
  test("accepts a token for this resource and reads scopes", async () => {
    const privateKey = await signer();
    const jwt = await token(privateKey, { sub: "user-1", scope: "mcp:read mcp:write" });
    const claims = await verifyMcpAccessToken(jwt, { issuer, resource });
    expect(claims.sub).toBe("user-1");
    expect(claims.iss).toBe(issuer);
    expect(claims.scopes).toEqual(["mcp:read", "mcp:write"]);
  });

  test("rejects the wrong audience", async () => {
    const privateKey = await signer();
    const jwt = await token(privateKey, { sub: "user-1", scope: "mcp:read" }, { audience: "https://other.example/mcp" });
    await expect(verifyMcpAccessToken(jwt, { issuer, resource })).rejects.toThrow();
  });

  test("rejects the wrong issuer", async () => {
    const privateKey = await signer();
    const jwt = await token(privateKey, { sub: "user-1", scope: "mcp:read" }, { issuer: "https://other.example" });
    await expect(verifyMcpAccessToken(jwt, { issuer, resource })).rejects.toThrow();
  });

  test("rejects an expired token", async () => {
    const privateKey = await signer();
    const jwt = await token(privateKey, { sub: "user-1", scope: "mcp:read" }, { exp: Math.floor(Date.now() / 1000) - 3600 });
    await expect(verifyMcpAccessToken(jwt, { issuer, resource })).rejects.toThrow();
  });
});
