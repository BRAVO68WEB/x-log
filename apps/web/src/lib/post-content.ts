import type { JSONContent } from "@tiptap/core";
import TurndownService from "turndown";
import {
  htmlHasVisibleContent,
  renderMarkdownSync,
  sanitizeHtmlSync,
} from "@xlog/markdown";

const STRUCTURAL = new Set([
  "doc",
  "paragraph",
  "heading",
  "blockquote",
  "bulletList",
  "orderedList",
  "listItem",
  "taskList",
  "taskItem",
  "codeBlock",
  "table",
  "tableRow",
  "tableCell",
  "tableHeader",
]);

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
});

function nodeHasSubstance(node: JSONContent): boolean {
  if (typeof node.text === "string" && node.text.trim().length > 0) return true;
  if (node.type === "image") {
    const src = node.attrs?.src;
    if (typeof src === "string" && src.length > 0) return true;
  }
  if (node.type && !STRUCTURAL.has(node.type)) return true;
  return Array.isArray(node.content) && node.content.some(nodeHasSubstance);
}

/** Empty `{ type: "doc", content: [] }` from MCP/REST creates is not real content. */
export function hasMeaningfulTipTapContent(content: unknown): content is JSONContent {
  if (!content || typeof content !== "object") return false;
  const doc = content as JSONContent;
  if (doc.type !== "doc") return false;
  const nodes = Array.isArray(doc.content) ? doc.content : [];
  return nodes.some(nodeHasSubstance);
}

function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

/** Markdown string the Novel editor can parse. HTML-only bodies are converted. */
export function editorInitialContent(input: {
  blocks?: unknown;
  markdown?: string | null;
  html?: string | null;
}): JSONContent | string {
  if (hasMeaningfulTipTapContent(input.blocks)) return input.blocks;
  const markdown = input.markdown ?? "";
  if (markdown.trim() && htmlHasVisibleContent(renderMarkdownSync(markdown))) {
    return markdown;
  }
  const htmlSource = [markdown, input.html ?? ""].find((value) => looksLikeHtml(value));
  if (htmlSource?.trim()) {
    const converted = turndown.turndown(sanitizeHtmlSync(htmlSource)).trim();
    if (converted) return converted;
  }
  if (markdown.trim()) return markdown;
  if (input.html?.trim()) return input.html;
  return "";
}
