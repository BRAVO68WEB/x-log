"use client";

import { PostCard } from "@/components/PostCard";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { BentoGrid, BentoCard, BentoCardContent } from "@/components/ui/bento-grid";
import { Hero } from "@/components/bento/Hero";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { AuthorDirectory } from "@/components/AuthorDirectory";
import { BrandMark } from "@/components/brand/BrandMark";
import { LandingField } from "@/components/Backgrounds/LandingField";
import { PageShell } from "@/components/layout/PageShell";
import { usePosts } from "@/hooks/usePosts";
import { useAuth } from "@/hooks/useAuth";
import { useInstanceSummary } from "@/hooks/useInstanceSummary";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

function HomeMasthead({ isAuthenticated }: { isAuthenticated: boolean }) {
  const { data } = useInstanceSummary();
  const name = data?.instance_name?.trim() || "x-log";
  const showName = name.toLowerCase() !== "x-log";

  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-3">
        <h1 className="flex flex-col gap-2">
          <BrandMark variant="hero" />
          {showName ? <span className="type-h1">{name}</span> : null}
        </h1>
        {data?.instance_description ? (
          <p className="type-meta max-w-2xl">{data.instance_description}</p>
        ) : null}
      </div>
      {isAuthenticated ? (
        <Link href="/editor" className="md:hidden">
          <Button>Write a Post</Button>
        </Link>
      ) : null}
    </header>
  );
}

export default function HomeClient() {
  const { isAuthenticated } = useAuth();
  const { posts, loading, loadingMore, hasMore, loadMore, error } = usePosts({
    limit: 12,
    autoLoad: true,
  });

  const frame = (body: ReactNode) => (
    <>
      <LandingField />
      <PageShell variant="feed" className="relative z-10 space-y-6">
        <HomeMasthead isAuthenticated={isAuthenticated} />
        <AuthorDirectory />
        {body}
      </PageShell>
    </>
  );

  if (loading && posts.length === 0) {
    return frame(
      <div className="flex justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    return frame(
      <div className="py-12 text-center">
        <p className="text-destructive">Error: {error}</p>
      </div>
    );
  }

  if (posts.length === 0) {
    return frame(
      <div className="py-12 text-center">
        <p className="text-muted-foreground">No posts found.</p>
      </div>
    );
  }

  const [featured, ...rest] = posts;
  const writeOffset = isAuthenticated ? 1 : 0;

  return frame(
    <BentoGrid columns={3} progressive>
          {featured ? (
          <Hero index={0}>
            <div className="flex h-full flex-col">
              {featured.banner_url && (
                <Link href={`/post/${featured.id}`} className="min-h-48 flex-1">
                  <div className="relative h-full w-full">
                    <Image
                      src={featured.banner_url}
                      alt={featured.title}
                      fill
                      sizes="(max-width: 768px) 100vw, 800px"
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                </Link>
              )}
              <div
                className={cn("flex flex-col p-6", !featured.banner_url && "flex-1 justify-center")}
              >
                <Link href={`/post/${featured.id}`}>
                  <h2 className="mb-2 break-words font-heading text-xl font-normal leading-tight tracking-[-0.02em] transition-colors hover:text-primary sm:text-2xl">
                    {featured.title}
                  </h2>
                </Link>
                {featured.summary && (
                  <p className="mb-4 line-clamp-4 text-muted-foreground">{featured.summary}</p>
                )}
                <div className="mb-4 flex items-center justify-between text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/u/${featured.author.username}`}
                      className="flex items-center gap-2 transition-colors hover:text-primary"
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
                    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                    </svg>
                    <span className="tabular-nums">{featured.like_count}</span>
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
          </Hero>
          ) : null}

          {isAuthenticated && (
            <BentoCard size="1x1" index={1} accent className="hidden md:block">
              <BentoCardContent className="flex h-full flex-col items-center justify-center gap-3 p-6">
                <svg
                  className="h-8 w-8 text-primary"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                  />
                </svg>
                <Link href="/editor">
                  <Button>Write a Post</Button>
                </Link>
              </BentoCardContent>
            </BentoCard>
          )}

          {/* Remaining posts as 1x1 cards */}
          {rest.map((post, i) => (
            <BentoCard key={post.id} size="1x1" index={i + 1 + writeOffset}>
              <PostCard {...post} flat />
            </BentoCard>
          ))}

          {hasMore && (
            <BentoCard size="full" index={posts.length + writeOffset}>
              <BentoCardContent className="flex flex-col items-center gap-2 p-6">
                <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading..." : "Load more"}
                </Button>
              </BentoCardContent>
            </BentoCard>
          )}
          {!hasMore && posts.length > 0 && (
            <BentoCard size="full" index={posts.length + writeOffset + 1}>
              <BentoCardContent className="p-4 text-center text-sm text-muted-foreground">
                End of posts
              </BentoCardContent>
            </BentoCard>
          )}
    </BentoGrid>
  );
}
