/** Escape a GFM table cell. Backslashes first, then pipes. */
export function escapeMarkdownTableCell(content: string): string {
  return content.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
}
