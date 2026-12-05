const CLIENT_IP_HEADERS = ["x-forwarded-for", "cf-connecting-ip", "x-real-ip", "forwarded"];

/**
 * Drop client-supplied forwarding headers. Optionally set one X-Forwarded-For
 * from the platform socket address (`request.ip`), never from the inbound header.
 */
export function headersForBackendProxy(
  incoming: Headers,
  platformIp?: string | null,
  skip: readonly string[] = ["host", "connection", "content-length"]
): Headers {
  const skipSet = new Set([...skip, ...CLIENT_IP_HEADERS].map((name) => name.toLowerCase()));
  const headers = new Headers();
  incoming.forEach((value, key) => {
    if (skipSet.has(key.toLowerCase())) return;
    headers.set(key, value);
  });
  const ip = platformIp?.trim();
  if (ip) headers.set("x-forwarded-for", ip);
  return headers;
}

/** Next 16's `NextRequest` type omits `ip`, but some hosts still set it at runtime. */
export function platformIp(request: unknown): string | null {
  if (!request || typeof request !== "object" || !("ip" in request)) return null;
  const ip = (request as { ip?: unknown }).ip;
  if (typeof ip !== "string") return null;
  const trimmed = ip.trim();
  return trimmed || null;
}
