"use client";

import { useState, use, type CSSProperties, type ReactNode } from "react";
import { PostList } from "@/components/PostList";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BentoGrid, BentoCard, BentoCardContent } from "@/components/ui/bento-grid";
import SpotlightCard from "@/components/ui/spotlight-card";
import { useQuery } from "react-query";
import Image from "next/image";
import { FaGithub, FaGlobe, FaLinkedin, FaReddit, FaTwitter, FaYoutube } from "react-icons/fa";
import { AnalyticsBeacon } from "@/components/AnalyticsBeacon";
import { ProfileField } from "@/components/Backgrounds/RouteFields";
import { PageShell } from "@/components/layout/PageShell";
import { useThemePaint } from "@/components/motion/useThemePaint";
import { cn } from "@/lib/utils";

const profileSurface = {
  "--spotlight-card-surface": "hsl(var(--card))",
  "--spotlight-card-border": "hsl(var(--border))",
  "--spotlight-card-shadow": "none",
} as CSSProperties;

function ProfileSurface({
  light,
  className,
  children,
}: {
  light: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <SpotlightCard
      className={cn("h-full", className)}
      theme={light ? "light" : "dark"}
      spotlightColor="hsl(var(--primary))"
      intensity={light ? 0.1 : 0.16}
      softness={0.78}
      spotlightSize={280}
      borderGlow={0.45}
      flare={false}
      grain={0}
      style={profileSurface}
    >
      {children}
    </SpotlightCard>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-heading text-xs font-normal uppercase tracking-[0.16em] text-muted-foreground">
      {children}
    </h2>
  );
}

function actorUrlToHandle(data: {
  remote_actor: string;
  remote_domain: string | null;
  remote_username: string | null;
}): {
  url: string;
  handle: string;
} {
  try {
    if (data.remote_username && data.remote_domain) {
      return {
        url: `https://${data.remote_domain}/@${data.remote_username}`,
        handle: `@${data.remote_username}@${data.remote_domain}`,
      };
    }
    const parsed = new URL(data.remote_actor);
    const segments = parsed.pathname.split("/").filter(Boolean);
    const username = segments[segments.length - 1] || data.remote_actor;
    return {
      url: data.remote_actor,
      handle: `@${username}@${parsed.hostname}`,
    };
  } catch {
    return {
      url: data.remote_actor,
      handle: data.remote_actor,
    };
  }
}

export default function UserProfileClient(props: { params: Promise<{ username: string }> }) {
  const params = use(props.params);
  interface Profile {
    social_youtube: string | undefined;
    social_linkedin: string | undefined;
    social_reddit: string | undefined;
    social_twitter: string | undefined;
    social_x?: string | null;
    full_name?: string | null;
    bio?: string | null;
    avatar_url?: string | null;
    banner_url?: string | null;
    instance_domain?: string | null;
    actor_url?: string | null;
    social_github?: string | null;
    social_website?: string | null;
    support_url?: string | null;
    support_text?: string | null;
  }
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [followers, setFollowers] = useState<
    Array<{
      remote_actor: string;
      approved: boolean;
      created_at: string;
      remote_domain: string | null;
      remote_username: string | null;
    }>
  >([]);
  const [following, setFollowing] = useState<
    Array<{
      remote_actor: string;
      accepted: boolean;
      created_at: string;
      remote_domain: string | null;
      remote_username: string | null;
    }>
  >([]);
  const [copied, setCopied] = useState(false);
  const { light } = useThemePaint();

  const query = useQuery<Profile>(
    ["profile", params.username],
    async () => {
      const res = await fetch(`/api/profiles/${params.username}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed to load profile" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      return res.json() as Promise<Profile>;
    },
    {
      onSuccess: (data) => setProfile(data),
      onSettled: () => setLoading(false),
    }
  );

  const followersQuery = useQuery<{
    items: {
      remote_actor: string;
      inbox_url: string;
      approved: boolean;
      created_at: string;
      remote_domain: string | null;
      remote_username: string | null;
    }[];
  }>(
    ["followers", params.username],
    async () => {
      const res = await fetch(`/api/profiles/${params.username}/followers`, {
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed to load followers" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      return res.json();
    },
    {
      onSuccess: (data) =>
        setFollowers(
          data.items.map((i) => ({
            remote_actor: i.remote_actor,
            approved: i.approved,
            created_at: i.created_at,
            remote_domain: i.remote_domain,
            remote_username: i.remote_username,
          }))
        ),
    }
  );

  const followingQuery = useQuery<{
    items: {
      remote_actor: string;
      inbox_url: string;
      activity_id: string;
      accepted: boolean;
      created_at: string;
      remote_domain: string | null;
      remote_username: string | null;
    }[];
  }>(
    ["following", params.username],
    async () => {
      const res = await fetch(`/api/profiles/${params.username}/following`, {
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed to load following" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      return res.json();
    },
    {
      onSuccess: (data) =>
        setFollowing(
          data.items.map((i) => ({
            remote_actor: i.remote_actor,
            accepted: i.accepted,
            created_at: i.created_at,
            remote_domain: i.remote_domain,
            remote_username: i.remote_username,
          }))
        ),
    }
  );

  const handleCopyHandle = () => {
    if (!profile?.instance_domain) return;
    const handle = `@${params.username}@${profile.instance_domain}`;
    navigator.clipboard.writeText(handle).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (loading || query.isLoading) {
    return (
      <main className="min-h-screen py-8">
        <PageShell variant="profile" className="flex min-h-[400px] items-center justify-center">
          <LoadingSpinner size="lg" />
        </PageShell>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="min-h-screen py-8">
        <PageShell variant="profile">
        <BentoGrid columns={3} className="md:grid-cols-2 lg:grid-cols-3">
          <BentoCard size="full" index={0}>
            <BentoCardContent className="p-8 text-center">
              <h1 className="text-4xl font-normal tracking-[-0.03em] mb-4 font-heading">
                Profile not found
              </h1>
              <p className="text-muted-foreground">
                The user you&apos;re looking for doesn&apos;t exist.
              </p>
            </BentoCardContent>
          </BentoCard>
        </BentoGrid>
        </PageShell>
      </main>
    );
  }

  const socialLinks = [
    { url: profile.social_github, icon: FaGithub, label: "GitHub" },
    { url: profile.social_website, icon: FaGlobe, label: "Website" },
    { url: profile.social_x || profile.social_twitter, icon: FaTwitter, label: "X" },
    { url: profile.social_reddit, icon: FaReddit, label: "Reddit" },
    { url: profile.social_youtube, icon: FaYoutube, label: "YouTube" },
    { url: profile.social_linkedin, icon: FaLinkedin, label: "LinkedIn" },
  ].filter((link) => link.url);

  return (
    <main className="relative z-0 min-h-screen py-8">
      <AnalyticsBeacon path={`/u/${params.username}`} />
      <PageShell variant="profile" className="space-y-10">
        <div className="relative">
          <ProfileField />
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">
          <ProfileSurface light={light} className="md:col-span-3">
            <div className="relative h-48 w-full sm:h-56">
              {profile.banner_url ? (
                <Image
                  src={profile.banner_url}
                  alt=""
                  fill
                  sizes="(max-width: 768px) 100vw, 1152px"
                  className="object-cover object-center"
                  unoptimized
                />
              ) : (
                <div className="absolute inset-0 bg-accent" />
              )}
            </div>
            <div className="px-6 pb-6 sm:px-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex min-w-0 items-end gap-4">
                  <Avatar className="-mt-12 h-[88px] w-[88px] shrink-0 border-4 border-card sm:h-24 sm:w-24">
                    {profile.avatar_url ? (
                      <AvatarImage
                        src={profile.avatar_url}
                        alt={profile.full_name?.split(" ")[0] || params.username}
                      />
                    ) : null}
                    <AvatarFallback className="text-2xl">
                      {(profile.full_name || params.username)[0]?.toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 pb-1">
                    <h1 className="truncate font-heading text-3xl font-normal tracking-[-0.03em] sm:text-4xl">
                      {profile.full_name || params.username}
                    </h1>
                    <p className="mt-1 truncate font-mono text-sm text-muted-foreground">
                      @{params.username}
                      {profile.instance_domain && `@${profile.instance_domain}`}
                    </p>
                  </div>
                </div>
                {profile.support_url && (
                  <a
                    href={profile.support_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0"
                  >
                    <Button>{profile.support_text || "Support me !!"}</Button>
                  </a>
                )}
              </div>
              {profile.bio && (
                <p className="mt-5 max-w-2xl text-base leading-relaxed">{profile.bio}</p>
              )}
            </div>
          </ProfileSurface>

          {socialLinks.length > 0 && (
            <ProfileSurface
              light={light}
              className={profile.instance_domain ? "md:col-span-2" : "md:col-span-3"}
            >
              <div className="p-6">
                <SectionLabel>Links</SectionLabel>
                <div className="mt-4 flex flex-wrap gap-2">
                  {socialLinks.map((link) => (
                    <a
                      key={link.label}
                      href={link.url!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-accent"
                    >
                      <link.icon className="text-sm text-muted-foreground" aria-hidden="true" />
                      {link.label}
                    </a>
                  ))}
                </div>
              </div>
            </ProfileSurface>
          )}

          {profile.instance_domain && (
            <ProfileSurface light={light} className={socialLinks.length > 0 ? "" : "md:col-span-3"}>
              <div className="flex h-full flex-col p-6">
                <SectionLabel>Fediverse</SectionLabel>
                <p className="mt-4 font-mono text-base text-foreground">
                  @{params.username}@{profile.instance_domain}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={handleCopyHandle}>
                    {copied ? "Copied" : "Copy handle"}
                  </Button>
                  <a
                    href={`/${params.username}.rss`}
                    className="rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    RSS
                  </a>
                  <a
                    href={`/${params.username}.atom`}
                    className="rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    Atom
                  </a>
                </div>
              </div>
            </ProfileSurface>
          )}
          </div>
        </div>

        <section>
          <h2 className="type-h2 mb-5 border-b border-border pb-3">Posts</h2>
          <PostList author={params.username} />
        </section>

        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <ProfileSurface light={light}>
            <div className="p-6">
              <SectionLabel>Followers</SectionLabel>
              <div className="mt-4">
              {followersQuery.isLoading ? (
                <div className="py-4">
                  <LoadingSpinner size="sm" />
                </div>
              ) : followers.length === 0 ? (
                <p className="text-muted-foreground">No followers yet</p>
              ) : (
                <ul className="space-y-2">
                  {followers.map((f) => (
                    <li
                      key={f.remote_actor}
                      className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
                    >
                      <a
                        href={actorUrlToHandle(f).url}
                        target="_blank"
                        rel="noreferrer"
                        title={f.remote_actor}
                        className="truncate text-primary hover:underline"
                      >
                        {actorUrlToHandle(f).handle}
                      </a>
                      <Badge variant={f.approved ? "default" : "secondary"}>
                        {f.approved ? "approved" : "pending"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              </div>
            </div>
          </ProfileSurface>

          <ProfileSurface light={light}>
            <div className="p-6">
              <SectionLabel>Following</SectionLabel>
              <div className="mt-4">
              {followingQuery.isLoading ? (
                <div className="py-4">
                  <LoadingSpinner size="sm" />
                </div>
              ) : following.length === 0 ? (
                <p className="text-muted-foreground">Not following anyone yet</p>
              ) : (
                <ul className="space-y-2">
                  {following.map((f) => (
                    <li
                      key={f.remote_actor}
                      className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
                    >
                      <a
                        href={actorUrlToHandle(f).url}
                        target="_blank"
                        rel="noreferrer"
                        title={f.remote_actor}
                        className="truncate text-primary hover:underline"
                      >
                        {actorUrlToHandle(f).handle}
                      </a>
                      <Badge variant={f.accepted ? "default" : "secondary"}>
                        {f.accepted ? "accepted" : "pending"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              </div>
            </div>
          </ProfileSurface>
        </div>
      </PageShell>
    </main>
  );
}
