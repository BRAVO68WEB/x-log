import { describe, expect, test } from "bun:test";
import { headersForBackendProxy, platformIp } from "./proxy-headers";

describe("headersForBackendProxy", () => {
  test("drops client forwarding headers unless a platform IP is supplied", () => {
    const incoming = new Headers({
      authorization: "Bearer t",
      "x-forwarded-for": "1.2.3.4",
      "cf-connecting-ip": "5.6.7.8",
      "x-real-ip": "9.9.9.9",
      forwarded: "for=1.2.3.4",
      host: "evil.example",
    });
    const headers = headersForBackendProxy(incoming, null);
    expect(headers.get("authorization")).toBe("Bearer t");
    expect(headers.get("x-forwarded-for")).toBeNull();
    expect(headers.get("cf-connecting-ip")).toBeNull();
    expect(headers.get("x-real-ip")).toBeNull();
    expect(headers.get("forwarded")).toBeNull();
    expect(headers.get("host")).toBeNull();
  });

  test("reads a platform ip and ignores requests that do not expose one", () => {
    expect(platformIp({ ip: " 203.0.113.10 " })).toBe("203.0.113.10");
    expect(platformIp({ ip: "1.2.3.4", headers: new Headers({ "x-forwarded-for": "9.9.9.9" }) })).toBe(
      "1.2.3.4"
    );
    expect(platformIp(new Request("https://example.test"))).toBeNull();
  });

  test("sets a single X-Forwarded-For from the platform address", () => {
    const headers = headersForBackendProxy(
      new Headers({ "x-forwarded-for": "1.2.3.4", accept: "application/json" }),
      "203.0.113.10"
    );
    expect(headers.get("x-forwarded-for")).toBe("203.0.113.10");
    expect(headers.get("accept")).toBe("application/json");
  });
});
