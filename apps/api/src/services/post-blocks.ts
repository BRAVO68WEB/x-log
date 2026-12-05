/** Placeholder TipTap doc used when a post is authored as markdown only. */
export function emptyContentBlocks(): Record<string, unknown> {
  return { type: "doc", content: [] };
}

/**
 * Blocks to persist on create/update.
 * Returns undefined when an update should leave the stored doc alone.
 * A markdown-only update clears stale blocks so the editor follows
 * content_markdown instead of an older (or empty) TipTap doc.
 */
export function resolveStoredBlocks(
  data: {
    content_blocks?: Record<string, unknown> | null;
    content_markdown?: string;
  },
  previous?: {
    content_blocks_json?: unknown;
    content_markdown?: string;
  }
): Record<string, unknown> | undefined {
  if (data.content_blocks !== undefined) {
    return (data.content_blocks || emptyContentBlocks()) as Record<string, unknown>;
  }
  if (!previous) return emptyContentBlocks();
  if (
    data.content_markdown !== undefined &&
    data.content_markdown !== previous.content_markdown
  ) {
    return emptyContentBlocks();
  }
  return undefined;
}
