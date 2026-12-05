export const FEDERATION_HTTP_TIMEOUT_MS = 10_000;
export const MAX_DELIVERY_ATTEMPTS = 5;
export const RETRY_CLAIM_STALE_MS = 60_000;

export function deliveryRetryDelayMs(attemptCount: number): number {
  const attempt = Math.max(0, Math.floor(attemptCount));
  return Math.min(1000 * 2 ** attempt, 3_600_000);
}

export function workerErrorDelayMs(now = Date.now()): number {
  return 1000 + (now % 250);
}

export function retryIsDue(updatedAt: Date, attemptCount: number, now = Date.now()): boolean {
  return now >= new Date(updatedAt).getTime() + deliveryRetryDelayMs(attemptCount);
}

export function claimIsStale(updatedAt: Date, now = Date.now(), staleMs = RETRY_CLAIM_STALE_MS): boolean {
  return now - new Date(updatedAt).getTime() >= staleMs;
}

export function activityTypeFromJson(json: string | null | undefined): string | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as { type?: unknown };
    return typeof parsed.type === "string" && parsed.type ? parsed.type : null;
  } catch {
    return null;
  }
}

export function activityIdFromJson(json: string | null | undefined): string | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as { id?: unknown };
    return typeof parsed.id === "string" && parsed.id ? parsed.id : null;
  } catch {
    return null;
  }
}

export function stringifyActivityJson(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value.trim() ? value : null;
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

export type OutboundResolution =
  | { action: "send"; json: string; type: string | null }
  | { action: "missing_json" }
  | { action: "build" };

/**
 * Retries (claimed, or any row that already has attempts) must send the stored
 * activity. They never rebuild a Create. A first attempt without JSON is built
 * from the post.
 */
export function resolveOutboundActivity(input: {
  claimed: boolean;
  jobJson?: string | null;
  storedJson?: unknown;
  attemptCount: number;
}): OutboundResolution {
  const jobJson = input.jobJson?.trim() ? input.jobJson : null;
  const stored = stringifyActivityJson(input.storedJson);
  if (input.claimed) {
    const json = jobJson || stored;
    if (!json || !activityTypeFromJson(json)) return { action: "missing_json" };
    return { action: "send", json, type: activityTypeFromJson(json) };
  }
  if (jobJson && activityTypeFromJson(jobJson)) {
    return { action: "send", json: jobJson, type: activityTypeFromJson(jobJson) };
  }
  if (input.attemptCount > 0) {
    if (stored && activityTypeFromJson(stored)) {
      return { action: "send", json: stored, type: activityTypeFromJson(stored) };
    }
    return { action: "missing_json" };
  }
  return { action: "build" };
}
