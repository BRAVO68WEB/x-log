"use client";

import { useState, use } from "react";
import Link from "next/link";
import Image from "next/image";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { TableOfContents, readingMinutes } from "@/components/TableOfContents";
import { MermaidRenderer } from "@/components/MermaidRenderer";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useQuery } from "react-query";
import { useMutation } from "react-query";
import { useAuth } from "@/hooks/useAuth";
import { postsApi } from "@/lib/api";
import { AnalyticsBeacon } from "@/components/AnalyticsBeacon";
import { renderPostBodySync } from "@xlog/markdown";
import { PageShell, publicColumnWidth } from "@/components/layout/PageShell";

function visibleText(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function articleHtml(html: string, title: string, summary: string | null) {
  let next = html.trim();
  const heading = next.match(/^<h([1-6])(\s[^>]*)?>([\s\S]*?)<\/h\1>/i);
  if (heading && visibleText(heading[3]).toLowerCase() === title.trim().toLowerCase()) {
    next = next.slice(heading[0].length).trim();
  }
  if (!summary) return next;
  const lead = next.match(/^<p(\s[^>]*)?>([\s\S]*?)<\/p>/i);
  if (lead && visibleText(lead[2]) === summary.trim()) {
    next = next.slice(lead[0].length).trim();
  }
  return next;
}

interface Post {
  id: string;
  title: string;
  summary?: string | null;
  content_html: string;
  content_markdown?: string | null;
  banner_url?: string | null;
  published_at: string | null;
  hashtags: string[];
  like_count: number;
  liked_by_me?: boolean;
  author_id: string;
  author: {
    username: string;
    full_name?: string | null;
    avatar_url?: string | null;
  };
}

export default function PostClient(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { user } = useAuth();
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);

  // first-party analytics beacon (no-op if feature flag off)

  const query = useQuery<Post>(
    ["post", params.id],
    async () => {
      const res = await fetch(`/api/posts/${params.id}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed to load post" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      return res.json() as Promise<Post>;
    },
    {
      onSuccess: (data) => setPost(data),
      onSettled: () => setLoading(false),
    }
  );

  const likeMutation = useMutation(
    async () => {
      if (!post) throw new Error("Post not loaded");
      return post.liked_by_me ? postsApi.unlike(post.id) : postsApi.like(post.id);
    },
    {
      onMutate: () => {
        if (!post) return;
        setPost({
          ...post,
          liked_by_me: !post.liked_by_me,
          like_count: Math.max(0, post.like_count + (post.liked_by_me ? -1 : 1)),
        });
      },
      onSuccess: (data) => {
        setPost((current) =>
          current
            ? {
                ...current,
                liked_by_me: data.liked_by_me,
                like_count: data.like_count,
              }
            : current
        );
      },
      onError: () => {
        void query.refetch();
      },
    }
  );

  const handleLike = () => {
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(`/post/${params.id}`)}`;
      return;
    }
    likeMutation.mutate();
  };

  if (loading || query.isLoading) {
    return (
      <main className="py-8">
        <PageShell
          variant="read"
          className={`flex min-h-[400px] items-center justify-center ${publicColumnWidth}`}
        >
          <LoadingSpinner size="lg" />
        </PageShell>
      </main>
    );
  }

  if (!post) {
    return (
      <main className="py-8">
        <PageShell variant="read" className={publicColumnWidth}>
          <Card className="w-full">
            <CardContent className="p-8 text-center">
              <h1 className="text-2xl font-normal tracking-[-0.02em] font-heading mb-2">
                Post not found
              </h1>
              <p className="text-muted-foreground">
                The post you&apos;re looking for doesn&apos;t exist.
              </p>
            </CardContent>
          </Card>
        </PageShell>
      </main>
    );
  }

  const bodyHtml = articleHtml(
    renderPostBodySync({
      content_html: post.content_html,
      content_markdown: post.content_markdown,
    }),
    post.title,
    post.summary ?? null
  );
  const hasToc = (bodyHtml.match(/<h[1-6]\b/gi) || []).length >= 1;
  const minutes = readingMinutes(post.content_html);
  const authorName = post.author.full_name || post.author.username;
  const published = post.published_at
    ? new Date(post.published_at).toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "Draft";

  return (
    <main className="py-8 sm:py-12">
      <AnalyticsBeacon path={`/post/${post.id}`} postId={post.id} />
      <PageShell
        variant="read"
        className={`relative z-10 bg-background ${publicColumnWidth}`}
      >
        {hasToc && (
          <aside className="absolute bottom-0 right-full top-0 mr-6 hidden w-52 2xl:block">
            <div className="sticky top-24">
              <TableOfContents contentHtml={bodyHtml} />
            </div>
          </aside>
        )}
        <article className="min-w-0 w-full">
          <h1 className="font-heading text-4xl font-normal tracking-[-0.04em] leading-[1.05] sm:text-5xl">
            {post.title}
          </h1>
          {post.summary && (
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
              {post.summary}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href={`/u/${post.author.username}`} className="flex items-center gap-3">
              <Avatar className="h-10 w-10">
                {post.author.avatar_url ? (
                  <AvatarImage src={post.author.avatar_url} alt={authorName} />
                ) : (
                  <AvatarFallback>{authorName[0]?.toUpperCase()}</AvatarFallback>
                )}
              </Avatar>
              <span>
                <span className="block text-sm font-medium text-foreground">{authorName}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">
                  @{post.author.username} · {published} · {minutes} min read
                </span>
              </span>
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={handleLike}
                disabled={likeMutation.isLoading}
                className={[
                  "flex items-center gap-1 rounded-full px-2 py-1 text-sm transition-colors",
                  post.liked_by_me
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                ].join(" ")}
                aria-label={post.liked_by_me ? "Unlike post" : "Like post"}
              >
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                </svg>
                <span>{post.like_count}</span>
              </button>
              {user && (user.id === post.author_id || user.role === "admin") && (
                <Link href={`/editor/${post.id}`}>
                  <Button variant="outline" size="sm">
                    Edit
                  </Button>
                </Link>
              )}
            </div>
          </div>
          {post.banner_url && (
            <div className="relative mt-8 h-64 w-full overflow-hidden rounded-2xl sm:h-96">
              <Image
                src={post.banner_url}
                alt=""
                className="object-cover object-center"
                unoptimized
                fill
                sizes="(max-width: 768px) 100vw, 768px"
              />
            </div>
          )}
          {hasToc && (
            <div className="mt-8 2xl:hidden">
              <TableOfContents contentHtml={bodyHtml} />
            </div>
          )}
          {bodyHtml && (
            <MermaidRenderer contentHtml={bodyHtml} className="prose mt-10 max-w-none" />
          )}
          {post.hashtags && post.hashtags.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-2 border-t border-border pt-6">
              {post.hashtags.map((tag) => (
                <Link key={tag} href={`/search?hashtag=${encodeURIComponent(tag)}&type=post`}>
                  <Badge variant="secondary" className="cursor-pointer">
                    #{tag}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </article>
      </PageShell>
    </main>
  );
}
