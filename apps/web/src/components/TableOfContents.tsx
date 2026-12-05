"use client";

import { useMemo, useEffect, useState, useRef } from "react";

interface TocItem {
  id: string;
  text: string;
  level: number;
  minutes: number;
}

function plainText(html: string) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function minutesFor(text: string) {
  const words = plainText(text).split(" ").filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

export function readingMinutes(html: string) {
  return minutesFor(html);
}

export function TableOfContents({ contentHtml }: { contentHtml: string }) {
  const [activeId, setActiveId] = useState<string>("");
  const observerRef = useRef<IntersectionObserver | null>(null);

  const headings = useMemo(() => {
    if (typeof window === "undefined") return [];
    const parser = new DOMParser();
    const doc = parser.parseFromString(contentHtml, "text/html");
    const items: TocItem[] = [];
    const parts = contentHtml.split(/(?=<h[1-6]\b)/i).filter((part) => /^<h[1-6]\b/i.test(part));
    doc.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((el, index) => {
      const id = el.getAttribute("id");
      if (id) {
        items.push({
          id,
          text: el.textContent || "",
          level: parseInt(el.tagName[1], 10),
          minutes: minutesFor(parts[index] || ""),
        });
      }
    });
    return items;
  }, [contentHtml]);

  useEffect(() => {
    if (headings.length < 1) return;

    observerRef.current?.disconnect();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: "-80px 0px -60% 0px", threshold: 0.1 }
    );

    observerRef.current = observer;

    for (const heading of headings) {
      const el = document.getElementById(heading.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [headings]);

  if (headings.length < 1) return null;

  const minLevel = Math.min(...headings.map((h) => h.level));

  return (
    <nav aria-label="Table of contents">
      <h2 className="mb-4 text-sm font-medium text-foreground">On this page</h2>
      <ul className="space-y-3 border-l border-border pl-4 text-sm">
        {headings.map((h) => (
          <li key={h.id} style={{ paddingLeft: `${(h.level - minLevel) * 12}px` }}>
            <a
              href={`#${h.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(h.id)?.scrollIntoView({ behavior: "smooth" });
              }}
              className={`flex items-baseline justify-between gap-3 py-0.5 leading-snug transition-colors ${
                activeId === h.id
                  ? "font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{h.text}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{h.minutes} min</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm text-muted-foreground">{readingMinutes(contentHtml)} min read</p>
    </nav>
  );
}
