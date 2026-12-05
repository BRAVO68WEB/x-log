import { getDb, getInstanceSettings } from "@xlog/db";
import { generateId } from "@xlog/snowflake";
import {
  activityPubDistribution,
  getActorUrlSync,
  getFollowersUrlSync,
  createDeleteActivity,
} from "@xlog/ap";
import { enqueueDeliveriesToFollowers } from "../lib/redis";
import {
  insertPostVersion,
  shouldCreatePostVersion,
  type PostVersionSnapshot,
} from "./post-versions";

const EMPTY_CONTENT_BLOCKS = {
  type: "doc",
  content: [],
} satisfies Record<string, unknown>;

export type PostActor = { id: string; username: string; role?: string };

export type CreatePostInput = {
  title: string;
  content_markdown: string;
  banner_url?: string | null;
  content_blocks?: Record<string, unknown>;
  hashtags?: string[];
  visibility?: "public" | "unlisted" | "private";
  summary?: string | null;
  /** Stable retry key. Unique per author when set. */
  client_request_id?: string | null;
  /**
   * When true, reuse an unpublished post with the same title and markdown
   * updated in the last 10 minutes. MCP sets this; the web editor does not.
   */
  dedupe_recent?: boolean;
};

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

function isUniqueViolation(err: unknown): boolean {
  let current: unknown = err;
  for (let i = 0; i < 4 && current && typeof current === "object"; i++) {
    if ("code" in current && (current as { code?: unknown }).code === "23505") return true;
    current = "cause" in current ? (current as { cause?: unknown }).cause : null;
  }
  return false;
}

export type UpdatePostInput = Partial<CreatePostInput>;

export class PostServiceError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 = 400
  ) {
    super(message);
    this.name = "PostServiceError";
  }
}

function extractImageUrls(doc: unknown): string[] {
  const urls: string[] = [];
  function walk(node: any) {
    if (!node) return;
    if (node.type === "image" && node.attrs?.src) {
      urls.push(node.attrs.src);
    }
    if (Array.isArray(node.content)) {
      node.content.forEach(walk);
    }
  }
  walk(doc);
  return urls;
}

function extractMarkdownImageUrls(markdown?: string | null): string[] {
  if (!markdown) return [];
  const urls: string[] = [];
  const regex = /!\[[^\]]*\]\((https?:\/\/[^)\s]+(?:\s+"[^"]*")?)\)/g;
  for (const match of markdown.matchAll(regex)) {
    const rawUrl = match[1]?.trim();
    if (!rawUrl) continue;
    urls.push(rawUrl.split(/\s+"/)[0]);
  }
  return urls;
}

export async function linkMediaToPost(
  db: ReturnType<typeof getDb>,
  postId: string,
  bannerUrl?: string | null,
  contentBlocks?: unknown,
  markdown?: string | null
) {
  try {
    if (bannerUrl) {
      await db
        .updateTable("media")
        .set({ post_id: postId, asset_type: "banner" })
        .where("url", "=", bannerUrl)
        .where("post_id", "is", null)
        .execute();
    }
    if (contentBlocks && typeof contentBlocks === "object") {
      for (const url of extractImageUrls(contentBlocks)) {
        await db
          .updateTable("media")
          .set({ post_id: postId })
          .where("url", "=", url)
          .where("post_id", "is", null)
          .execute();
      }
    }
    for (const url of extractMarkdownImageUrls(markdown)) {
      await db
        .updateTable("media")
        .set({ post_id: postId })
        .where("url", "=", url)
        .where("post_id", "is", null)
        .execute();
    }
  } catch (err) {
    console.error("Failed to link media to post:", err);
  }
}

export function assertCanEditPost(
  postAuthorId: string,
  actor: PostActor
): void {
  if (postAuthorId !== actor.id && actor.role !== "admin") {
    throw new PostServiceError("Forbidden", 403);
  }
}

async function loadCreatedPost(postId: string) {
  const db = getDb();
  return db
    .selectFrom("posts")
    .innerJoin("users", "users.id", "posts.author_id")
    .leftJoin("user_profiles", "user_profiles.user_id", "users.id")
    .select([
      "posts.id",
      "posts.title",
      "posts.banner_url",
      "posts.content_markdown",
      "posts.summary",
      "posts.hashtags",
      "posts.like_count",
      "posts.published_at",
      "posts.updated_at",
      "posts.visibility",
      "users.username",
      "user_profiles.full_name",
      "user_profiles.avatar_url",
    ])
    .where("posts.id", "=", postId)
    .executeTakeFirstOrThrow();
}

export async function createPost(actor: PostActor, data: CreatePostInput) {
  const db = getDb();
  const settings = await getInstanceSettings();

  if (data.client_request_id) {
    const existing = await db
      .selectFrom("posts")
      .select("id")
      .where("author_id", "=", actor.id)
      .where("client_request_id", "=", data.client_request_id)
      .executeTakeFirst();
    if (existing) return loadCreatedPost(existing.id);
  }

  if (data.dedupe_recent) {
    const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const existing = await db
      .selectFrom("posts")
      .select("id")
      .where("author_id", "=", actor.id)
      .where("title", "=", data.title)
      .where("content_markdown", "=", data.content_markdown)
      .where("published_at", "is", null)
      .where("updated_at", ">=", cutoff)
      .orderBy("updated_at", "desc")
      .executeTakeFirst();
    if (existing) return loadCreatedPost(existing.id);
  }

  const postId = generateId();
  const apObjectId = `https://${settings.instance_domain}/post/${postId}`;
  const hashtags = data.hashtags ?? [];
  const visibility = data.visibility ?? "public";

  const blocks = (data.content_blocks || EMPTY_CONTENT_BLOCKS) as Record<
    string,
    unknown
  >;

  try {
    await db
      .insertInto("posts")
      .values({
        id: postId,
        author_id: actor.id,
        title: data.title,
        banner_url: data.banner_url || null,
        content_markdown: data.content_markdown,
        content_blocks_json: blocks as any,
        summary: data.summary || null,
        hashtags,
        visibility,
        ap_object_id: apObjectId,
        like_count: 0,
        current_version: 1,
        client_request_id: data.client_request_id ?? null,
      })
      .execute();
  } catch (err) {
    if (data.client_request_id && isUniqueViolation(err)) {
      const existing = await db
        .selectFrom("posts")
        .select("id")
        .where("author_id", "=", actor.id)
        .where("client_request_id", "=", data.client_request_id)
        .executeTakeFirst();
      if (existing) return loadCreatedPost(existing.id);
    }
    throw err;
  }

  await insertPostVersion(
    postId,
    1,
    {
      title: data.title,
      content_markdown: data.content_markdown,
      content_blocks_json: blocks,
      summary: data.summary || null,
      banner_url: data.banner_url || null,
      hashtags,
    },
    { changelog: "Initial version", createdBy: actor.id }
  );

  await linkMediaToPost(
    db,
    postId,
    data.banner_url,
    data.content_blocks,
    data.content_markdown
  );

  return loadCreatedPost(postId);
}

export async function updatePost(
  actor: PostActor,
  id: string,
  data: UpdatePostInput
) {
  const db = getDb();
  const post = await db
    .selectFrom("posts")
    .select([
      "author_id",
      "published_at",
      "visibility",
      "title",
      "content_markdown",
      "content_blocks_json",
      "summary",
      "banner_url",
      "hashtags",
      "current_version",
    ])
    .where("id", "=", id)
    .executeTakeFirst();

  if (!post) throw new PostServiceError("Post not found", 404);
  assertCanEditPost(post.author_id, actor);

  const previous: PostVersionSnapshot = {
    title: post.title,
    content_markdown: post.content_markdown,
    content_blocks_json: (post.content_blocks_json || EMPTY_CONTENT_BLOCKS) as Record<
      string,
      unknown
    >,
    summary: post.summary,
    banner_url: post.banner_url,
    hashtags: post.hashtags || [],
  };

  const nextPartial: Partial<PostVersionSnapshot> = {};
  if (data.title !== undefined) nextPartial.title = data.title;
  if (data.content_markdown !== undefined) {
    nextPartial.content_markdown = data.content_markdown;
  }
  if (data.content_blocks !== undefined) {
    nextPartial.content_blocks_json = (data.content_blocks ||
      EMPTY_CONTENT_BLOCKS) as Record<string, unknown>;
  }
  if (data.summary !== undefined) nextPartial.summary = data.summary ?? null;
  if (data.banner_url !== undefined) nextPartial.banner_url = data.banner_url ?? null;
  if (data.hashtags !== undefined) nextPartial.hashtags = data.hashtags;

  const bumpVersion = shouldCreatePostVersion(previous, nextPartial);
  const newVersion = bumpVersion ? post.current_version + 1 : post.current_version;

  const { content_blocks, client_request_id: _clientRequestId, dedupe_recent: _dedupeRecent, ...rest } = data;
  await db
    .updateTable("posts")
    .set({
      ...rest,
      content_blocks_json:
        content_blocks !== undefined
          ? ((content_blocks || EMPTY_CONTENT_BLOCKS) as any)
          : undefined,
      ...(bumpVersion ? { current_version: newVersion } : {}),
      updated_at: new Date(),
    })
    .where("id", "=", id)
    .execute();

  if (bumpVersion) {
    const snapshot: PostVersionSnapshot = {
      title: data.title ?? previous.title,
      content_markdown: data.content_markdown ?? previous.content_markdown,
      content_blocks_json:
        content_blocks !== undefined
          ? ((content_blocks || EMPTY_CONTENT_BLOCKS) as Record<string, unknown>)
          : previous.content_blocks_json,
      summary: data.summary !== undefined ? data.summary ?? null : previous.summary,
      banner_url:
        data.banner_url !== undefined ? data.banner_url ?? null : previous.banner_url,
      hashtags: data.hashtags ?? previous.hashtags,
    };
    await insertPostVersion(id, newVersion, snapshot, {
      changelog: null,
      createdBy: actor.id,
    });
  }

  await linkMediaToPost(db, id, data.banner_url, content_blocks, data.content_markdown);

  if (post.published_at && activityPubDistribution(post.visibility).deliver) {
    try {
      const settings = await getInstanceSettings();
      if (settings.federation_enabled) {
        const activityId = `https://${settings.instance_domain}/ap/activities/${crypto.randomUUID()}`;
        await enqueueDeliveriesToFollowers(
          post.author_id,
          id,
          activityId,
          "Update",
          settings.instance_domain
        );
      }
    } catch (err) {
      console.error("Failed to enqueue Update deliveries:", err);
    }
  }

  return { id, message: "Post updated", current_version: newVersion };
}

export async function publishPost(actor: PostActor, id: string) {
  const db = getDb();
  const post = await db
    .selectFrom("posts")
    .select(["author_id", "visibility", "published_at"])
    .where("id", "=", id)
    .executeTakeFirst();

  if (!post) throw new PostServiceError("Post not found", 404);
  assertCanEditPost(post.author_id, actor);

  if (post.published_at) {
    return { id, message: "Post already published", published_at: post.published_at };
  }

  const publishedAt = new Date();
  const claimed = await db.transaction().execute(async (trx) =>
    trx
      .updateTable("posts")
      .set({ published_at: publishedAt, scheduled_at: null, updated_at: publishedAt })
      .where("id", "=", id)
      .where("published_at", "is", null)
      .returning("id")
      .executeTakeFirst()
  );

  if (!claimed) {
    const again = await db
      .selectFrom("posts")
      .select("published_at")
      .where("id", "=", id)
      .executeTakeFirst();
    if (again?.published_at) {
      return { id, message: "Post already published", published_at: again.published_at };
    }
    throw new PostServiceError("Post not found", 404);
  }

  if (activityPubDistribution(post.visibility).deliver) {
    try {
      const settings = await getInstanceSettings();
      if (settings.federation_enabled) {
        const activityId = `https://${settings.instance_domain}/ap/activities/${crypto.randomUUID()}`;
        await enqueueDeliveriesToFollowers(
          post.author_id,
          id,
          activityId,
          "Create",
          settings.instance_domain
        );
      }
    } catch (err) {
      console.error("Failed to enqueue Create deliveries:", err);
    }
  }

  try {
    const { captureServerEvent } = await import("../lib/posthog");
    void captureServerEvent("post_published", {
      post_id: id,
      visibility: post.visibility,
      author_id: post.author_id,
    });
  } catch {
    /* ignore */
  }

  return { id, message: "Post published", published_at: publishedAt };
}

/**
 * Schedule a draft for future publish. Requires feature flag scheduled_posts.
 * Worker publishes when scheduled_at <= now.
 */
export async function schedulePost(
  actor: PostActor,
  id: string,
  scheduledAt: Date
) {
  if (scheduledAt.getTime() <= Date.now() + 30_000) {
    throw new PostServiceError("Schedule time must be at least 30 seconds in the future", 400);
  }

  const db = getDb();
  const post = await db
    .selectFrom("posts")
    .select(["author_id", "published_at"])
    .where("id", "=", id)
    .executeTakeFirst();

  if (!post) throw new PostServiceError("Post not found", 404);
  assertCanEditPost(post.author_id, actor);

  if (post.published_at) {
    throw new PostServiceError("Cannot schedule an already published post", 400);
  }

  await db
    .updateTable("posts")
    .set({ scheduled_at: scheduledAt, updated_at: new Date() })
    .where("id", "=", id)
    .execute();

  return {
    id,
    message: "Post scheduled",
    scheduled_at: scheduledAt.toISOString(),
  };
}

export async function unschedulePost(actor: PostActor, id: string) {
  const db = getDb();
  const post = await db
    .selectFrom("posts")
    .select(["author_id", "published_at", "scheduled_at"])
    .where("id", "=", id)
    .executeTakeFirst();

  if (!post) throw new PostServiceError("Post not found", 404);
  assertCanEditPost(post.author_id, actor);

  await db
    .updateTable("posts")
    .set({ scheduled_at: null, updated_at: new Date() })
    .where("id", "=", id)
    .execute();

  return { id, message: "Schedule cleared" };
}

/** Used by worker — no session actor */
export async function publishDueScheduledPosts(): Promise<number> {
  const db = getDb();
  const now = new Date();
  let due: { id: string; author_id: string; visibility: string }[] = [];
  try {
    due = await db
      .selectFrom("posts")
      .select(["id", "author_id", "visibility"])
      .where("published_at", "is", null)
      .where("scheduled_at", "is not", null)
      .where("scheduled_at", "<=", now)
      .limit(50)
      .execute();
  } catch {
    // column missing before migration
    return 0;
  }

  let count = 0;
  for (const row of due) {
    try {
      await publishPost(
        { id: row.author_id, username: "system", role: "admin" },
        row.id
      );
      count += 1;
    } catch (err) {
      console.error(`[schedule] failed to publish ${row.id}:`, err);
    }
  }
  return count;
}

export async function deletePost(actor: PostActor, id: string) {
  const db = getDb();
  const post = await db
    .selectFrom("posts")
    .innerJoin("users", "users.id", "posts.author_id")
    .select([
      "posts.author_id",
      "posts.published_at",
      "posts.visibility",
      "posts.ap_object_id",
      "users.username",
    ])
    .where("posts.id", "=", id)
    .executeTakeFirst();

  if (!post) throw new PostServiceError("Post not found", 404);
  assertCanEditPost(post.author_id, actor);

  const deleteDistribution = activityPubDistribution(post.visibility);
  if (post.published_at && deleteDistribution.deliver && post.ap_object_id) {
    try {
      const settings = await getInstanceSettings();
      if (settings.federation_enabled) {
        const actorId = getActorUrlSync(post.username, settings.instance_domain);
        const followersUrl = getFollowersUrlSync(post.username, settings.instance_domain);
        const activityId = `https://${settings.instance_domain}/ap/activities/${crypto.randomUUID()}`;
        const deleteActivity = createDeleteActivity(
          activityId,
          actorId,
          post.ap_object_id,
          followersUrl,
          deleteDistribution.visibility
        );
        await enqueueDeliveriesToFollowers(
          post.author_id,
          id,
          activityId,
          "Delete",
          settings.instance_domain,
          JSON.stringify(deleteActivity)
        );
      }
    } catch (err) {
      console.error("Failed to enqueue Delete deliveries:", err);
    }
  }

  await db.deleteFrom("posts").where("id", "=", id).execute();
  return { id, message: "Post deleted" };
}
