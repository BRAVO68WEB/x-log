"use client";

import { PostCard } from "@/components/PostCard";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { BentoGrid, BentoCard, BentoCardContent } from "@/components/ui/bento-grid";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { AuthorDirectory } from "@/components/AuthorDirectory";

import { PageShell } from "@/components/layout/PageShell";
import { Wordmark } from "@/components/motion/Wordmark";
import { usePosts } from "@/hooks/usePosts";
import { useAuth } from "@/hooks/useAuth";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { useQuery } from "react-query";

function HomeMasthead() {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery(
    "instanceSettings",
    async () => {
      const res = await fetch("/api/public/instance", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load instance");
      return res.json() as Promise<{
        instance_name: string;
        instance_description: string | null;
      }>;
    },
    { staleTime: 5 * 60 * 1000 }
  );
  const name = data?.instance_name || "x-log";

  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <Wordmark as="h1" className="type-display text-4xl sm:text-5xl">
          {name}
        </Wordmark>
        {data?.instance_description && (
          <p className="mt-3 max-w-xl text-muted-foreground">{data.instance_description}</p>
        )}
      </div>
      {isAuthenticated && (
        <Link href="/editor" className="shrink-0">
          <Button>Write</Button>
        </Link>
      )}
    </header>
  );
}

function HomeFrame({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen py-10 sm:py-16">
      <PageShell variant="feed" className="relative z-10 bg-background space-y-8">
        <HomeMasthead />
        {children}
      </PageShell>
    </main>
  );
}

export default function HomeClient() {
  const { posts, loading, loadingMore, hasMore, loadMore, error } = usePosts({
    limit: 12,
    autoLoad: true,
  });

  if (loading && posts.length === 0) {
    return (
      <HomeFrame>
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      </HomeFrame>
    );
  }

  if (error) {
    return (
      <HomeFrame>
        <div className="py-12 text-center">
          <p className="text-destructive">Error: {error}</p>
        </div>
      </HomeFrame>
    );
  }

  if (posts.length === 0) {
    return (
      <HomeFrame>
        <div className="py-12 text-center">
          <p className="text-muted-foreground">No posts found.</p>
        </div>
      </HomeFrame>
    );
  }

  const [featured, ...rest] = posts;

  return (
    <HomeFrame>
        <BentoGrid columns={3} className="md:grid-cols-2 lg:grid-cols-3">
          <BentoCard size="2x2" index={0} className="h-full">
            <div className="flex h-full flex-col">
              {featured.banner_url && (
                <Link href={`/post/${featured.id}`} className="relative block min-h-56 flex-1 sm:min-h-64">
                  <Image
                    src={featured.banner_url}
                    alt={featured.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 800px"
                    className="object-cover"
                    unoptimized
                  />
                </Link>
              )}
              <div
                className={cn("flex shrink-0 flex-col p-6", !featured.banner_url && "flex-1 justify-center")}
              >
                <Link href={`/post/${featured.id}`}>
                  <h2 className="text-xl sm:text-2xl font-normal tracking-[-0.02em] leading-tight mb-2 hover:text-primary transition-colors font-heading break-words">
                    {featured.title}
                  </h2>
                </Link>
                {featured.summary && (
                  <p className="text-muted-foreground mb-4 line-clamp-4">{featured.summary}</p>
                )}
                <div className="flex items-center justify-between text-sm text-muted-foreground mb-4">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/u/${featured.author.username}`}
                      className="hover:text-primary transition-colors flex items-center gap-2"
                    >
                      <Avatar className="h-7 w-7">
                        {featured.author.avatar_url ? (
                          <AvatarImage
                            src={featured.author.avatar_url}
                            alt={
                              featured.author.full_name?.split(" ")[0] || featured.author.username
                            }
                          />
                        ) : (
                          <AvatarFallback>
                            {(featured.author.full_name ||
                              featured.author.username)[0]?.toUpperCase()}
                          </AvatarFallback>
                        )}
                      </Avatar>
                      <span>
                        {featured.author.full_name?.split(" ")[0] || featured.author.username}
                      </span>
                    </Link>
                    {featured.published_at && (
                      <>
                        <span>·</span>
                        <time dateTime={featured.published_at}>
                          {new Date(featured.published_at).toLocaleDateString()}
                        </time>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                    </svg>
                    <span>{featured.like_count}</span>
                  </div>
                </div>
                {featured.hashtags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {featured.hashtags.map((tag) => (
                      <Link key={tag} href={`/search?hashtag=${encodeURIComponent(tag)}&type=post`}>
                        <Badge variant="secondary" className="cursor-pointer hover:bg-secondary/60">
                          #{tag}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </BentoCard>

          {/* Remaining posts as 1x1 cards */}
          {rest.map((post, i) => (
            <BentoCard key={post.id} size="1x1" index={i + 1}>
              <PostCard {...post} flat />
            </BentoCard>
          ))}

          {/* Load more */}
          {hasMore && (
            <BentoCard size="full" index={posts.length}>
              <BentoCardContent className="p-6 flex flex-col items-center gap-2">
                <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading..." : "Load more"}
                </Button>
              </BentoCardContent>
            </BentoCard>
          )}
          {!hasMore && posts.length > 0 && (
            <BentoCard size="full" index={posts.length + 1}>
              <BentoCardContent className="p-4 text-center text-sm text-muted-foreground">
                End of posts
              </BentoCardContent>
            </BentoCard>
          )}
        </BentoGrid>
        <AuthorDirectory />
    </HomeFrame>
  );
}
