import { describe, expect, test } from "bun:test";
import { createPkcePair, mergeVerifiedOidcProfile, openidDiscoveryUrl } from "./oidc";

describe("openidDiscoveryUrl", () => {
  test("appends the well-known path once", () => {
    expect(openidDiscoveryUrl("https://idp.example/issuer")).toBe(
      "https://idp.example/issuer/.well-known/openid-configuration"
    );
    expect(
      openidDiscoveryUrl("https://idp.example/issuer/.well-known/openid-configuration")
    ).toBe("https://idp.example/issuer/.well-known/openid-configuration");
  });
});

describe("mergeVerifiedOidcProfile", () => {
  test("keeps sub and email_verified from the ID token", () => {
    const merged = mergeVerifiedOidcProfile(
      {
        sub: "from-token",
        iss: "https://idp.example",
        email: "ada@example.com",
        email_verified: true,
      },
      {
        sub: "from-userinfo",
        email: "other@example.com",
        email_verified: false,
        name: "Ada",
      }
    );
    expect(merged.sub).toBe("from-token");
    expect(merged.iss).toBe("https://idp.example");
    expect(merged.email_verified).toBe(true);
    expect(merged.email).toBe("ada@example.com");
    expect(merged.name).toBe("Ada");
  });

  test("does not trust userinfo email_verified when the token omits it", () => {
    const merged = mergeVerifiedOidcProfile(
      { sub: "subject", iss: "https://idp.example" },
      { sub: "other", email: "ada@example.com", email_verified: true }
    );
    expect(merged.email_verified).toBe(false);
    expect(merged.email).toBeUndefined();
    expect(merged.sub).toBe("subject");
  });
});

describe("createPkcePair", () => {
  test("uses an S256 challenge", () => {
    const { verifier, challenge } = createPkcePair();
    expect(verifier.length).toBeGreaterThan(40);
    expect(challenge).not.toBe(verifier);
    expect(challenge).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
