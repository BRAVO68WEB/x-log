import { describe, expect, test } from "bun:test";
import { escapeMarkdownTableCell } from "./markdown-table";

describe("escapeMarkdownTableCell", () => {
  test("escapes backslashes before pipes", () => {
    expect(escapeMarkdownTableCell("a\\b|c")).toBe("a\\\\b\\|c");
    expect(escapeMarkdownTableCell("plain")).toBe("plain");
    expect(escapeMarkdownTableCell("|")).toBe("\\|");
  });
});
