import { describe, expect, test } from "bun:test";
import { renderMarkdownSync, renderPostBody, renderPostBodySync } from "./index";

describe("renderPostBody", () => {
  test("renders markdown when html is missing", () => {
    const html = renderPostBodySync({
      content_html: "",
      content_markdown: "# Hello\n\nThis is **bold**.",
    });
    expect(html).toContain("Hello");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toBe(
      renderMarkdownSync("# Hello\n\nThis is **bold**.")
    );
  });

  test("keeps a pre-rendered html body unchanged", () => {
    const provided = "<p>Already highlighted</p>";
    expect(
      renderPostBodySync({
        content_html: provided,
        content_markdown: "<p>Other</p>",
      })
    ).toBe(provided);
  });

  test("renders sanitized html when the strict markdown pipeline would be blank", async () => {
    const source =
      '<h2>Notes</h2><p>Hello <strong>there</strong></p><script>alert(1)</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">click</a>';
    expect(renderMarkdownSync(source)).toBe("");

    const html = renderPostBodySync({ content_markdown: source });
    const asyncHtml = await renderPostBody({ content_markdown: source });
    expect(asyncHtml).toBe(html);
    expect(html).toContain("Notes");
    expect(html).toContain("there");
    expect(html.toLowerCase()).not.toContain("<script");
    expect(html.toLowerCase()).not.toContain("onerror");
    expect(html.toLowerCase()).not.toContain("javascript:");
  });

  test("escapes source that sanitizing still cannot show", () => {
    const html = renderPostBodySync({
      content_html: "   ",
      content_markdown: "<script>alert(1)</script>",
    });
    expect(html).toContain("alert(1)");
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
  });

  test("keeps an image-only html body", () => {
    const provided = '<p><img src="https://example.com/a.png" alt=""></p>';
    expect(
      renderPostBodySync({ content_html: provided, content_markdown: "unused" })
    ).toBe(provided);
  });
});
