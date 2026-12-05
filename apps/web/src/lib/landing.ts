type LandingInstanceSummary = {
  use_profile_as_landing: boolean;
  primary_profile: {
    username: string;
  } | null;
};

/**
 * Instance summary URLs. Only the configured API origin is fetched.
 * The browser request origin is never a candidate (SSRF via Host).
 */
export function instanceApiCandidates(env?: {
  BACKEND_API_URL?: string;
  NEXT_PUBLIC_API_URL?: string;
}): string[] {
  const source = env ?? {
    BACKEND_API_URL: process.env.BACKEND_API_URL,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  };
  const urls: string[] = [];
  const backendApiUrl = source.BACKEND_API_URL?.replace(/\/$/, "");
  if (backendApiUrl) urls.push(`${backendApiUrl}/api/public/instance`);

  const nextPublicApiUrl = source.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (nextPublicApiUrl && nextPublicApiUrl !== backendApiUrl) {
    urls.push(`${nextPublicApiUrl}/api/public/instance`);
  }
  return urls;
}

export async function resolveLandingProfileFromInstance(
  _selfOrigin?: string,
  _options: { includeSelfOrigin?: boolean } = {}
): Promise<string | null> {
  // The request origin is not a fetch target. Callers still pass it so the
  // middleware signature stays stable.
  void _selfOrigin;
  void _options;
  const candidateUrls = instanceApiCandidates();

  for (const url of candidateUrls) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);

    try {
      const res = await fetch(url, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) {
        continue;
      }

      const summary = (await res.json()) as LandingInstanceSummary;
      const useProfileAsLanding = summary?.use_profile_as_landing === true;
      const username = summary?.primary_profile?.username;

      if (useProfileAsLanding && typeof username === "string" && username.trim()) {
        return `/u/${encodeURIComponent(username.trim())}`;
      }

      return null;
    } catch {
      // Continue to next endpoint.
    } finally {
      clearTimeout(timeout);
    }
  }

  return null;
}

function normalizePathname(pathname: string): string {
  if (pathname === "/") return pathname;
  return pathname.replace(/\/+$/, "");
}

export function isLandingRedirectTarget(
  pathname: string,
  landingPath: string | null
): landingPath is string {
  if (!landingPath) return false;

  const normalizedLandingPath = normalizePathname(landingPath);
  const normalizedPathname = normalizePathname(pathname);

  if (normalizedLandingPath === "/") return false;
  if (!normalizedLandingPath.startsWith("/u/")) return false;

  return normalizedPathname !== normalizedLandingPath;
}
