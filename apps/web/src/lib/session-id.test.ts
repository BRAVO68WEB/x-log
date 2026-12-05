import { describe, expect, test } from "bun:test";
import { createAnalyticsSessionId } from "./session-id";

describe("createAnalyticsSessionId", () => {
  test("prefers randomUUID", () => {
    const id = createAnalyticsSessionId({
      randomUUID: () => "11111111-1111-4111-8111-111111111111",
      getRandomValues: () => {
        throw new Error("should not be used");
      },
    } as Crypto);
    expect(id).toBe("11111111-1111-4111-8111-111111111111");
  });

  test("falls back to getRandomValues", () => {
    const id = createAnalyticsSessionId({
      getRandomValues(bytes: Uint8Array) {
        bytes.fill(7);
        return bytes;
      },
    } as Crypto);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id.includes(".")).toBe(false);
  });
});
