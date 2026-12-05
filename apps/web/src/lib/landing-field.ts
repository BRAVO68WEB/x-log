export type LandingFieldMode = "geometry" | "magnet";

/**
 * GeometryLines is the default. Magnet Lines is the animated option.
 * The switch is NEXT_PUBLIC_LANDING_FIELD because a full-viewport WebGL
 * field is a deploy cost, not a per-theme preference, and it needs no migration.
 */
export function landingFieldMode(value: string | undefined | null): LandingFieldMode {
  return value?.trim().toLowerCase() === "magnet" ? "magnet" : "geometry";
}

export function profileIsInstanceLanding(
  summary:
    | {
        use_profile_as_landing?: boolean;
        primary_profile?: { username?: string | null } | null;
      }
    | null
    | undefined,
  username: string
): boolean {
  if (summary?.use_profile_as_landing !== true) return false;
  const primary = summary.primary_profile?.username?.trim();
  return Boolean(primary) && primary === username;
}
