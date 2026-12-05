"use client";

import { use } from "react";
import { useQuery } from "react-query";
import { useAuth } from "@/hooks/useAuth";
import { postsApi } from "@/lib/api";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import EditorClient from "../Client";
import type { JSONContent } from "@tiptap/core";
import { PageShell } from "@/components/layout/PageShell";

function hasMeaningfulTipTapContent(content: JSONContent | null): boolean {
  if (!content || content.type !== "doc") {
    return false;
  }

  const nodes = Array.isArray(content.content) ? content.content : [];
  if (nodes.length === 0) {
    return false;
  }

  const hasText = (node: JSONContent): boolean => {
    if (typeof node.text === "string" && node.text.trim().length > 0) {
      return true;
    }
    if (node.type === "image" && typeof node.attrs?.src === "string") {
      return true;
    }
    return Array.isArray(node.content) && node.content.some(hasText);
  };

  return nodes.some(hasText);
}

export default function EditPostClient(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { user, loading: authLoading } = useAuth();

  const {
    data: post,
    isLoading,
    error,
  } = useQuery(["post-edit", params.id], () => postsApi.get(params.id), { enabled: !!user });

  if (authLoading || isLoading) {
    return (
      <PageShell variant="write">
        <div className="max-w-4xl mx-auto flex justify-center items-center min-h-[400px]">
          <LoadingSpinner size="lg" />
        </div>
      </PageShell>
    );
  }

  if (error || !post) {
    return (
      <PageShell variant="write">
        <div className="max-w-4xl mx-auto text-center py-16">
          <h1 className="text-2xl font-normal tracking-[-0.02em] mb-2">Post not found</h1>
          <p className="text-muted-foreground">
            {error instanceof Error ? error.message : "The post could not be loaded."}
          </p>
        </div>
      </PageShell>
    );
  }

  // Check authorization: only author or admin can edit
  if (user && user.id !== post.author_id && user.role !== "admin") {
    return (
      <PageShell variant="write">
        <div className="max-w-4xl mx-auto text-center py-16">
          <h1 className="text-2xl font-normal tracking-[-0.02em] mb-2">Forbidden</h1>
          <p className="text-muted-foreground">You don&apos;t have permission to edit this post.</p>
        </div>
      </PageShell>
    );
  }

  // Some older/markdown-authored posts have an empty TipTap doc stored as
  // content_blocks_json. Fall back to rendered HTML so edit opens real content.
  const initialContent: JSONContent | string = hasMeaningfulTipTapContent(post.content_blocks_json)
    ? (post.content_blocks_json as JSONContent)
    : post.content_html || "";

  return (
    <EditorClient
      postId={post.id}
      initialContent={initialContent}
      initialTitle={post.title}
      initialSummary={post.summary || undefined}
      initialHashtags={post.hashtags}
      initialBannerUrl={post.banner_url || undefined}
      isPublished={!!post.published_at}
    />
  );
}
