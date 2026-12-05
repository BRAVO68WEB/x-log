import { describe, expect, test } from "bun:test";
import {
  activityIdFromJson,
  activityTypeFromJson,
  claimIsStale,
  deliveryRetryDelayMs,
  resolveOutboundActivity,
  retryIsDue,
  workerErrorDelayMs,
} from "./delivery";

describe("delivery retry policy", () => {
  test("backs off and caps at one hour", () => {
    expect(deliveryRetryDelayMs(0)).toBe(1000);
    expect(deliveryRetryDelayMs(1)).toBe(2000);
    expect(deliveryRetryDelayMs(3)).toBe(8000);
    expect(deliveryRetryDelayMs(30)).toBe(3_600_000);
  });

  test("error paths sleep at least a second", () => {
    expect(workerErrorDelayMs(0)).toBeGreaterThanOrEqual(1000);
    expect(workerErrorDelayMs(249)).toBeLessThan(2000);
  });

  test("retry is due only after the backoff", () => {
    const updated = new Date("2026-01-01T00:00:00.000Z");
    expect(retryIsDue(updated, 1, updated.getTime() + 1999)).toBe(false);
    expect(retryIsDue(updated, 1, updated.getTime() + 2000)).toBe(true);
  });

  test("a fresh retrying row is not stale", () => {
    const updated = new Date();
    expect(claimIsStale(updated, updated.getTime() + 1000)).toBe(false);
    expect(claimIsStale(updated, updated.getTime() + 60_000)).toBe(true);
  });
});

describe("resolveOutboundActivity", () => {
  const deleteJson = JSON.stringify({
    id: "https://example.com/ap/activities/del-1",
    type: "Delete",
    object: "https://example.com/post/1",
  });

  test("preserves the stored type and id on retry", () => {
    const resolved = resolveOutboundActivity({
      claimed: true,
      storedJson: JSON.parse(deleteJson),
      attemptCount: 2,
    });
    expect(resolved.action).toBe("send");
    if (resolved.action !== "send") return;
    expect(resolved.type).toBe("Delete");
    expect(activityTypeFromJson(resolved.json)).toBe("Delete");
    expect(activityIdFromJson(resolved.json)).toBe("https://example.com/ap/activities/del-1");
  });

  test("does not invent a Create when the stored activity is missing", () => {
    expect(
      resolveOutboundActivity({ claimed: true, attemptCount: 2, storedJson: null }).action
    ).toBe("missing_json");
    expect(
      resolveOutboundActivity({ claimed: false, attemptCount: 1, storedJson: null }).action
    ).toBe("missing_json");
  });

  test("builds only the first attempt", () => {
    expect(resolveOutboundActivity({ claimed: false, attemptCount: 0 }).action).toBe("build");
  });
});
