"use client";

import { useState, use } from "react";
import Link from "next/link";
import Image from "next/image";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { TableOfContents } from "@/components/TableOfContents";
import { MermaidRenderer } from "@/components/MermaidRenderer";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useQuery } from "react-query";
import { useMutation } from "react-query";
import { useAuth } from "@/hooks/useAuth";
import { postsApi } from "@/lib/api";
import { AnalyticsBeacon } from "@/components/AnalyticsBeacon";
import { renderPostBodySync } from "@xlog/markdown";

interface Post {
  id: string;
  title: string;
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
      <main className="min-h-screen py-8 px-4">
        <div className="max-w-4xl mx-auto flex justify-center items-center min-h-[400px]">
          <LoadingSpinner size="lg" />
        </div>
      </main>
    );
  }

  if (!post) {
    return (
      <main className="min-h-screen py-8 px-4">
        <Card className="max-w-4xl mx-auto">
          <CardContent className="p-8 text-center">
            <h1 className="text-2xl font-normal tracking-[-0.02em] font-heading mb-2">
              Post not found
            </h1>
            <p className="text-muted-foreground">
              The post you&apos;re looking for doesn&apos;t exist.
            </p>
          </CardContent>
        </Card>
      </main>
    );
  }

  const bodyHtml = renderPostBodySync({
    content_html: post.content_html,
    content_markdown: post.content_markdown,
  });

  return (
    <main className="min-h-screen py-8 px-4">
      <AnalyticsBeacon path={`/post/${post.id}`} postId={post.id} />
      <div className="max-w-6xl mx-auto flex gap-8">
        <Card className="flex-1 min-w-0">
          <CardContent className="p-8">
            <h1 className="text-4xl font-normal tracking-[-0.03em] mb-4 font-heading">
              {post.title}
            </h1>
            <div className="flex items-center gap-3 text-muted-foreground mb-4 pb-4">
              <span>By</span>
              <Link
                href={`/u/${post.author.username}`}
                className="hover:text-primary transition-colors font-medium flex items-center gap-2"
              >
                <Avatar className="h-8 w-8">
                  {post.author.avatar_url ? (
                    <AvatarImage
                      src={post.author.avatar_url}
                      alt={post.author.full_name?.split(" ")[0] || post.author.username}
                    />
                  ) : (
                    <AvatarFallback>
                      {(post.author.full_name || post.author.username)[0]?.toUpperCase()}
                    </AvatarFallback>
                  )}
                </Avatar>
                <span>{post.author.full_name?.split(" ")[0] || post.author.username}</span>
              </Link>
              <span>·</span>
              <span>
                {post.published_at ? new Date(post.published_at).toLocaleDateString() : "Draft"}
              </span>
              <div className="ml-auto flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleLike}
                  disabled={likeMutation.isLoading}
                  className={[
                    "flex items-center gap-1 rounded-full px-2 py-1 transition-colors",
                    post.liked_by_me
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  ].join(" ")}
                  aria-label={post.liked_by_me ? "Unlike post" : "Like post"}
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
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
            <Separator className="mb-6" />
            {post.banner_url && (
              <div className="relative w-full h-64 mb-8 overflow-hidden rounded-lg">
                <Image
                  src={post.banner_url}
                  alt={post.title}
                  className="object-cover"
                  unoptimized
                  fill
                />
              </div>
            )}
            {/* Mobile ToC: shown inline above content */}
            <div className="lg:hidden mb-6">
              <TableOfContents contentHtml={bodyHtml} />
            </div>
            <MermaidRenderer
              contentHtml={bodyHtml}
              className="prose prose-lg max-w-none"
            />
            {post.hashtags && post.hashtags.length > 0 && (
              <>
                <Separator className="my-8" />
                <div className="flex flex-wrap gap-2">
                  {post.hashtags.map((tag) => (
                    <Link key={tag} href={`/search?hashtag=${encodeURIComponent(tag)}&type=post`}>
                      <Badge variant="secondary" className="cursor-pointer">
                        #{tag}
                      </Badge>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
        {/* Desktop ToC sidebar */}
        <aside className="hidden lg:block w-64 shrink-0">
          <div className="sticky top-24">
            <TableOfContents contentHtml={bodyHtml} />
          </div>
        </aside>
      </div>
    </main>
  );
}
