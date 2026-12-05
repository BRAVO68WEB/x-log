"use client";

import { use } from "react";
import { useQuery } from "react-query";
import { useAuth } from "@/hooks/useAuth";
import { postsApi } from "@/lib/api";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import EditorClient from "../Client";
import { PageShell } from "@/components/layout/PageShell";
import { editorInitialContent } from "@/lib/post-content";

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

  // MCP/REST posts store an empty TipTap doc. Open the markdown (or HTML
  // converted to markdown) so the editor is not blank.
  const initialContent = editorInitialContent({
    blocks: post.content_blocks_json,
    markdown: post.content_markdown,
    html: post.content_html,
  });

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
