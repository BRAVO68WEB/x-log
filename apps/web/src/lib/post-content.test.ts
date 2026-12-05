import { describe, expect, test } from "bun:test";
import { editorInitialContent, hasMeaningfulTipTapContent } from "./post-content";

const emptyDoc = { type: "doc", content: [] };

describe("editorInitialContent", () => {
  test("empty blocks fall back to markdown", () => {
    expect(
      editorInitialContent({ blocks: emptyDoc, markdown: "# Hello\n\nBody" })
    ).toBe("# Hello\n\nBody");
    expect(hasMeaningfulTipTapContent(emptyDoc)).toBe(false);
    expect(hasMeaningfulTipTapContent(null)).toBe(false);
  });

  test("real blocks win over markdown", () => {
    const blocks = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "From blocks" }] }],
    };
    expect(editorInitialContent({ blocks, markdown: "# Other" })).toBe(blocks);
  });

  test("image and embed nodes count as content", () => {
    expect(
      hasMeaningfulTipTapContent({
        type: "doc",
        content: [{ type: "image", attrs: { src: "https://example.com/a.png" } }],
      })
    ).toBe(true);
    expect(
      hasMeaningfulTipTapContent({
        type: "doc",
        content: [{ type: "youtube", attrs: { src: "https://youtu.be/x" } }],
      })
    ).toBe(true);
    expect(
      hasMeaningfulTipTapContent({
        type: "doc",
        content: [{ type: "paragraph" }],
      })
    ).toBe(false);
  });

  test("html-only markdown becomes editor markdown without scripts", () => {
    const initial = editorInitialContent({
      blocks: emptyDoc,
      markdown:
        "<p>Hello <strong>there</strong></p><script>alert(1)</script>",
    });
    expect(typeof initial).toBe("string");
    expect(initial).toContain("Hello");
    expect(initial).toContain("there");
    expect(initial).not.toContain("alert");
    expect(initial).not.toContain("<script");
  });
});
