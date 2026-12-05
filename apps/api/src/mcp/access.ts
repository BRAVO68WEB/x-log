const TOOL_KIND: Record<string, "read" | "write"> = {
  get_posts: "read",
  get_post: "read",
  get_profile: "read",
  search: "read",
  get_instance_info: "read",
  list_drafts: "read",
  create_post: "write",
  update_post: "write",
  publish_post: "write",
  delete_post: "write",
};

export type McpScopeDecision =
  | { ok: true }
  | { ok: false; unknown: true }
  | { ok: false; required: string };

export function mcpToolScopeDecision(
  name: string,
  ctx: { authType?: string; scopes?: string[] }
): McpScopeDecision {
  const kind = TOOL_KIND[name];
  if (!kind) return { ok: false, unknown: true };
  const scopes = ctx.scopes ?? [];
  if (ctx.authType === "oauth") {
    const required = kind === "write" ? "mcp:write" : "mcp:read";
    return scopes.includes(required) ? { ok: true } : { ok: false, required };
  }
  const canWrite = scopes.includes("write") || scopes.includes("read_write");
  const canRead = canWrite || scopes.includes("read");
  if (kind === "write") return canWrite ? { ok: true } : { ok: false, required: "write" };
  return canRead ? { ok: true } : { ok: false, required: "read" };
}
