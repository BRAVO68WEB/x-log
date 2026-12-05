export function canManageFollowerDelivery(
  viewer: { username?: string | null; role?: string | null } | null | undefined,
  profileUsername: string
): boolean {
  if (!viewer?.username) return false;
  return viewer.username === profileUsername || viewer.role === "admin";
}
