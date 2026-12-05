import { describe, expect, test } from "bun:test";
import { emptyContentBlocks, resolveStoredBlocks } from "./post-blocks";

const rich = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "From the editor" }] }],
};

describe("resolveStoredBlocks", () => {
  test("create without blocks stores an empty doc", () => {
    expect(resolveStoredBlocks({ content_markdown: "# Hi" })).toEqual(emptyContentBlocks());
  });

  test("create keeps blocks the editor sent", () => {
    expect(
      resolveStoredBlocks({ content_markdown: "# Hi", content_blocks: rich })
    ).toEqual(rich);
  });

  test("null blocks become an empty doc", () => {
    expect(
      resolveStoredBlocks({ content_markdown: "# Hi", content_blocks: null })
    ).toEqual(emptyContentBlocks());
  });

  test("markdown-only update drops stale blocks", () => {
    expect(
      resolveStoredBlocks(
        { content_markdown: "# New" },
        { content_markdown: "# Old", content_blocks_json: rich }
      )
    ).toEqual(emptyContentBlocks());
  });

  test("title-only update leaves blocks alone", () => {
    expect(
      resolveStoredBlocks({}, { content_markdown: "# Old", content_blocks_json: rich })
    ).toBeUndefined();
  });

  test("explicit blocks win over a markdown change", () => {
    expect(
      resolveStoredBlocks(
        { content_markdown: "# New", content_blocks: rich },
        { content_markdown: "# Old", content_blocks_json: emptyContentBlocks() }
      )
    ).toEqual(rich);
  });
});
