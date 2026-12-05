import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeParse from "rehype-parse";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeHighlight from "rehype-highlight";
import rehypeStringify from "rehype-stringify";

const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    h1: [...(defaultSchema.attributes?.h1 || []), "id"],
    h2: [...(defaultSchema.attributes?.h2 || []), "id"],
    h3: [...(defaultSchema.attributes?.h3 || []), "id"],
    h4: [...(defaultSchema.attributes?.h4 || []), "id"],
    h5: [...(defaultSchema.attributes?.h5 || []), "id"],
    h6: [...(defaultSchema.attributes?.h6 || []), "id"],
    code: [...(defaultSchema.attributes?.code || []), "className"],
  },
};

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: false })
  .use(rehypeSlug)
  .use(rehypeSanitize, sanitizeSchema)
  .use(rehypeHighlight)
  .use(rehypeStringify);

// Raw HTML fragments (posts whose content_markdown is HTML, which remark drops).
const htmlFragmentProcessor = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeSlug)
  .use(rehypeSanitize, sanitizeSchema)
  .use(rehypeHighlight)
  .use(rehypeStringify);

export async function renderMarkdown(markdown: string): Promise<string> {
  const result = await processor.process(markdown);
  return String(result);
}

export function renderMarkdownSync(markdown: string): string {
  // For synchronous rendering when needed
  const result = processor.processSync(markdown);
  return String(result);
}

const htmlProcessor = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeSanitize, sanitizeSchema)
  .use(rehypeStringify);

/** Sanitize an HTML fragment. Remote ActivityPub content must go through this. */
export async function sanitizeHtml(html: string): Promise<string> {
  const result = await htmlProcessor.process(html);
  return String(result);
}

export function sanitizeHtmlSync(html: string): string {
  return String(htmlProcessor.processSync(html));
}

/** Visible text of HTML that has already been sanitized. */
export function textFromHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

const MEDIA_TAG = /<(img|video|audio|iframe|svg|table|pre|hr|object|picture)\b/i;

/** True when HTML would show text or media, not an empty shell. */
export function htmlHasVisibleContent(html: string | null | undefined): boolean {
  if (!html || !html.trim()) return false;
  if (textFromHtml(html).length > 0) return true;
  return MEDIA_TAG.test(html);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function plainTextHtml(source: string): string {
  const chunks = source
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
  const blocks = chunks.length > 0 ? chunks : [source.trim()];
  return blocks
    .map((part) => `<p>${escapeHtml(part).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

export type PostBodyInput = {
  /** Pre-rendered HTML. Used as-is when it already has visible content. */
  content_html?: string | null;
  content_markdown?: string | null;
};

function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function renderMarkdownBody(markdown: string): string {
  try {
    const rendered = renderMarkdownSync(markdown);
    if (htmlHasVisibleContent(rendered)) return rendered;
  } catch {
    // Fall through to the HTML / plain-text fallbacks.
  }

  // remark drops raw HTML (allowDangerousHtml: false). Posts stored as HTML
  // would otherwise render as an empty article. Sanitize the fragment instead.
  if (looksLikeHtml(markdown)) {
    try {
      const sanitized = String(htmlFragmentProcessor.processSync(markdown));
      if (htmlHasVisibleContent(sanitized)) return sanitized;
    } catch {
      // Fall through to escaped text.
    }
  }

  return plainTextHtml(markdown);
}

/**
 * HTML for the article page.
 * Prefers a non-empty content_html. Otherwise renders markdown, then
 * sanitized HTML when the markdown pipeline would be blank.
 */
export function renderPostBodySync(input: PostBodyInput): string {
  const provided = input.content_html ?? "";
  if (htmlHasVisibleContent(provided)) return provided;
  const markdown = input.content_markdown ?? "";
  if (!markdown.trim()) return provided;
  return renderMarkdownBody(markdown);
}

export async function renderPostBody(input: PostBodyInput): Promise<string> {
  return renderPostBodySync(input);
}
