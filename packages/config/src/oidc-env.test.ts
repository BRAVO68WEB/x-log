import { describe, expect, test } from "bun:test";
import { isWebOidcConfigured } from "./index";

const full = {
  OIDC_CLIENT_ID: "client",
  OIDC_CLIENT_SECRET: "secret",
  OIDC_REDIRECT_URI: "https://blog.example/auth/oidc/callback",
  OIDC_DISCOVERY_URL: "https://issuer.example/.well-known/openid-configuration",
};

describe("isWebOidcConfigured", () => {
  test("is true only when all four web login values are set", () => {
    expect(isWebOidcConfigured(full)).toBe(true);
    expect(isWebOidcConfigured({ ...full, OIDC_CLIENT_SECRET: undefined })).toBe(false);
    expect(isWebOidcConfigured({ ...full, OIDC_CLIENT_ID: undefined })).toBe(false);
    expect(isWebOidcConfigured({ ...full, OIDC_REDIRECT_URI: undefined })).toBe(false);
    expect(isWebOidcConfigured({ ...full, OIDC_DISCOVERY_URL: undefined })).toBe(false);
  });
});
