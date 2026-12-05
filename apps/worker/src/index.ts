import crypto from "crypto";
import Redis from "ioredis";
import { getEnv } from "@xlog/config";
import { getDb, getInstanceSettings } from "@xlog/db";
import {
  activityPubDistribution,
  assertPublicUrl,
  safeFetch,
  signRequest,
  createCreateActivity,
  createUpdateActivity,
  createArticleObject,
  getActorUrl,
  getFollowersUrl,
} from "@xlog/ap";
import {
  FEDERATION_HTTP_TIMEOUT_MS,
  MAX_DELIVERY_ATTEMPTS,
  activityTypeFromJson,
  claimIsStale,
  resolveOutboundActivity,
  retryIsDue,
  workerErrorDelayMs,
} from "./delivery";
import { renderMarkdownSync } from "@xlog/markdown";
import { startWorkerHealthServer } from "./health";
import { startOtelIfEnabled, withSpan } from "./otel";
import { captureServerEvent } from "./posthog";

await startOtelIfEnabled();

const env = getEnv();
const redis = new Redis(env.REDIS_URL);
const db = getDb();

console.log("Worker started");

interface DeliveryJob {
  activityId: string;
  userId: string;
  postId: string;
  inboxUrl: string;
  activityType?: "Create" | "Update" | "Delete" | "Like" | "Undo";
  activityJson?: string;
  /** Set when a scanner already moved the row to retrying. */
  claimed?: boolean;
  claimToken?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Process federation delivery jobs
async function processDeliveryJobs() {
  while (true) {
    try {
      const job = await redis.brpop("federation:deliveries", 5);
      if (job) {
        const [, jobData] = job;
        const delivery: DeliveryJob = JSON.parse(jobData);
        await deliverActivity(delivery);
      }
    } catch (error) {
      console.error("Error processing job:", error);
      await sleep(workerErrorDelayMs());
    }
  }
}

async function followerDeliveryPaused(userId: string, inboxUrl: string): Promise<boolean> {
  try {
    const row = await db
      .selectFrom("followers")
      .select("id")
      .where("local_user_id", "=", userId)
      .where("inbox_url", "=", inboxUrl)
      .where("delivery_paused", "=", true)
      .executeTakeFirst();
    return Boolean(row);
  } catch (err) {
    console.error("[federation] pause lookup failed; skipping inbox", err);
    return true;
  }
}

async function inboxDomainBlocked(inboxUrl: string): Promise<boolean> {
  try {
    const host = new URL(inboxUrl).hostname.toLowerCase();
    const row = await db
      .selectFrom("federation_domain_blocks")
      .select("id")
      .where("domain", "=", host)
      .executeTakeFirst();
    return Boolean(row);
  } catch (err) {
    console.error("[federation] blocklist lookup failed; skipping inbox", err);
    return true;
  }
}

async function markTerminal(id: string, lastError: string): Promise<void> {
  await db
    .updateTable("deliveries")
    .set({
      status: "failed",
      attempt_count: MAX_DELIVERY_ATTEMPTS,
      last_error: lastError.slice(0, 500),
      claim_token: null,
      updated_at: new Date(),
    })
    .where("id", "=", id)
    .execute();
}

async function claimDelivery(
  id: string,
  from: "pending" | "failed" | "retrying"
): Promise<string | null> {
  const token = crypto.randomUUID();
  let query = db
    .updateTable("deliveries")
    .set({
      status: "retrying",
      claim_token: token,
      updated_at: new Date(),
    })
    .where("id", "=", id)
    .where("status", "=", from);
  if (from === "retrying") {
    query = query.where("updated_at", "<", new Date(Date.now() - 60_000));
  }
  const row = await query.returning("claim_token").executeTakeFirst();
  return row?.claim_token ?? null;
}

async function takeSendLock(id: string, claimToken: string): Promise<boolean> {
  const next = crypto.randomUUID();
  const row = await db
    .updateTable("deliveries")
    .set({ claim_token: next, updated_at: new Date() })
    .where("id", "=", id)
    .where("status", "=", "retrying")
    .where("claim_token", "=", claimToken)
    .returning("id")
    .executeTakeFirst();
  return Boolean(row);
}

async function deliverActivity(delivery: DeliveryJob) {
  return withSpan(
    "federation.deliver",
    {
      "xlog.activity_id": delivery.activityId?.slice(0, 200),
      "xlog.activity_type": delivery.activityType || "Create",
    },
    async () => {
      const inboxUrl = delivery.inboxUrl?.trim() || "";
      if (!inboxUrl || !delivery.activityId) {
        console.warn("[federation] drop job with empty inbox or activity id");
        return;
      }

      let row = await db
        .selectFrom("deliveries")
        .selectAll()
        .where("activity_id", "=", delivery.activityId)
        .where("remote_inbox", "=", inboxUrl)
        .executeTakeFirst();

      if (!row) {
        await db
          .insertInto("deliveries")
          .values({
            id: crypto.randomUUID(),
            activity_id: delivery.activityId,
            remote_inbox: inboxUrl,
            status: "pending",
            attempt_count: 0,
            last_error: null,
            user_id: delivery.userId || null,
            post_id: delivery.postId || null,
            activity_json: null,
            claim_token: null,
          })
          .onConflict((oc) => oc.columns(["activity_id", "remote_inbox"]).doNothing())
          .execute();
        row = await db
          .selectFrom("deliveries")
          .selectAll()
          .where("activity_id", "=", delivery.activityId)
          .where("remote_inbox", "=", inboxUrl)
          .executeTakeFirst();
      }
      if (!row) return;
      if (row.status === "sent") return;

      const userId = delivery.userId || row.user_id || "";
      const postId = delivery.postId || row.post_id || "";
      if (!userId || !postId) {
        await markTerminal(row.id, "missing delivery metadata");
        return;
      }

      if (await followerDeliveryPaused(userId, inboxUrl) || (await inboxDomainBlocked(inboxUrl))) {
        await markTerminal(row.id, "delivery paused or domain blocked");
        return;
      }

      let claimToken = delivery.claimToken;
      if (delivery.claimed) {
        if (!claimToken || !(await takeSendLock(row.id, claimToken))) return;
      } else if (row.status === "retrying" && !claimIsStale(row.updated_at)) {
        return;
      } else {
        const from =
          row.status === "failed" ? "failed" : row.status === "retrying" ? "retrying" : "pending";
        claimToken = (await claimDelivery(row.id, from)) ?? undefined;
        if (!claimToken) return;
      }

      const resolved = resolveOutboundActivity({
        claimed: Boolean(delivery.claimed),
        jobJson: delivery.activityJson,
        storedJson: row.activity_json,
        attemptCount: row.attempt_count,
      });

      let body: string;
      let activityType: string | null = delivery.activityType ?? null;
      if (resolved.action === "missing_json") {
        await markTerminal(row.id, "missing activity_json");
        return;
      }
      if (resolved.action === "send") {
        body = resolved.json;
        activityType = resolved.type;
      } else {
        const post = await db
          .selectFrom("posts")
          .innerJoin("users", "users.id", "posts.author_id")
          .select([
            "posts.id as post_id",
            "posts.title",
            "posts.content_markdown",
            "posts.hashtags",
            "posts.summary",
            "posts.banner_url",
            "posts.published_at",
            "posts.updated_at",
            "posts.visibility",
            "users.id as user_id",
            "users.username",
          ])
          .where("posts.id", "=", postId)
          .executeTakeFirst();

        if (!post || !post.published_at) {
          await markTerminal(row.id, "post not found or not published");
          return;
        }
        const distribution = activityPubDistribution(post.visibility);
        if (!distribution.deliver) {
          await markTerminal(row.id, "private post is not federated");
          return;
        }

        const actorId = await getActorUrl(post.username);
        const followersUrl = await getFollowersUrl(post.username);
        const contentHtml = renderMarkdownSync(post.content_markdown);
        const article = await createArticleObject(
          post.post_id,
          actorId,
          post.title,
          contentHtml,
          post.published_at,
          post.hashtags,
          post.summary || undefined,
          post.banner_url,
          {
            updated: delivery.activityType === "Update" ? post.updated_at : undefined,
            visibility: distribution.visibility,
            followersUrl,
          }
        );
        const activity =
          delivery.activityType === "Update"
            ? createUpdateActivity(delivery.activityId, actorId, article, post.published_at)
            : createCreateActivity(delivery.activityId, actorId, article, post.published_at);
        activityType = activity.type;

        await db
          .insertInto("outbox_activities")
          .values({
            id: crypto.randomUUID(),
            user_id: post.user_id,
            activity_id: delivery.activityId,
            type: activity.type,
            object_id: article.id,
            raw: activity as any,
          })
          .onConflict((oc) => oc.columns(["activity_id"]).doNothing())
          .execute();

        body = JSON.stringify(activity);
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        await markTerminal(row.id, "activity_json is not valid JSON");
        return;
      }
      await db
        .updateTable("deliveries")
        .set({ activity_json: parsed as any })
        .where("id", "=", row.id)
        .execute();

      try {
        await assertPublicUrl(inboxUrl);
        const signed = await signRequest({
          method: "POST",
          url: inboxUrl,
          body,
          userId,
        });
        const response = await safeFetch(signed.url, {
          method: signed.method,
          headers: signed.headers,
          body: signed.body,
          followRedirects: false,
          timeoutMs: FEDERATION_HTTP_TIMEOUT_MS,
        });
        if (!response.ok) throw new Error(`Delivery failed: ${response.status}`);
        await db
          .updateTable("deliveries")
          .set((eb) => ({
            status: "sent",
            attempt_count: eb("attempt_count", "+", 1),
            last_error: null,
            claim_token: null,
            updated_at: new Date(),
          }))
          .where("id", "=", row.id)
          .execute();
      } catch (error) {
        console.error("Delivery error:", error);
        const nextAttempt = row.attempt_count + 1;
        await db
          .updateTable("deliveries")
          .set({
            status: "failed",
            attempt_count: nextAttempt,
            last_error: String(error).slice(0, 500),
            claim_token: null,
            updated_at: new Date(),
          })
          .where("id", "=", row.id)
          .execute();
        if (nextAttempt >= MAX_DELIVERY_ATTEMPTS) {
          await db
            .updateTable("followers")
            .set({
              delivery_paused: true,
              delivery_paused_at: new Date(),
              delivery_paused_reason: "max_attempts",
            })
            .where("local_user_id", "=", userId)
            .where("inbox_url", "=", inboxUrl)
            .where("delivery_paused", "=", false)
            .execute();
        }
        void captureServerEvent("federation_delivery_failed", {
          activity_id: delivery.activityId,
          activity_type: activityType || activityTypeFromJson(body) || "Create",
          remote_host: (() => {
            try {
              return new URL(inboxUrl).hostname;
            } catch {
              return "unknown";
            }
          })(),
          error: String(error).slice(0, 200),
        });
      }
    }
  );
}

// Process retry jobs
async function processRetryJobs() {
  while (true) {
    try {
      const candidates = await db
        .selectFrom("deliveries")
        .selectAll()
        .where("status", "in", ["failed", "retrying"])
        .where("attempt_count", "<", MAX_DELIVERY_ATTEMPTS)
        .execute();

      for (const delivery of candidates) {
        if (!delivery.remote_inbox || !delivery.user_id || !delivery.post_id) continue;
        if (delivery.status === "failed" && !retryIsDue(delivery.updated_at, delivery.attempt_count)) {
          continue;
        }
        if (delivery.status === "retrying" && !claimIsStale(delivery.updated_at)) continue;

        if (await followerDeliveryPaused(delivery.user_id, delivery.remote_inbox)) {
          await markTerminal(delivery.id, "delivery paused");
          continue;
        }
        const resolved = resolveOutboundActivity({
          claimed: true,
          storedJson: delivery.activity_json,
          attemptCount: delivery.attempt_count,
        });
        if (resolved.action !== "send") {
          await markTerminal(delivery.id, "missing activity_json");
          continue;
        }

        const token = await claimDelivery(
          delivery.id,
          delivery.status === "retrying" ? "retrying" : "failed"
        );
        if (!token) continue;

        const job: DeliveryJob = {
          activityId: delivery.activity_id,
          userId: delivery.user_id,
          postId: delivery.post_id,
          inboxUrl: delivery.remote_inbox,
          activityJson: resolved.json,
          activityType:
            resolved.type === "Create" ||
            resolved.type === "Update" ||
            resolved.type === "Delete" ||
            resolved.type === "Like" ||
            resolved.type === "Undo"
              ? resolved.type
              : undefined,
          claimed: true,
          claimToken: token,
        };
        await redis.lpush("federation:deliveries", JSON.stringify(job));
      }

      await sleep(60_000);
    } catch (error) {
      console.error("Error processing retry jobs:", error);
      await sleep(workerErrorDelayMs());
    }
  }
}

// Periodic replay cache cleanup
async function cleanupReplayCache() {
  while (true) {
    try {
      const cutoff = new Date(Date.now() - 30 * 60 * 1000); // 30 min
      await db.deleteFrom("replay_cache").where("created_at", "<", cutoff).execute();
    } catch (err) {
      console.error("Replay cache cleanup error:", err);
    }
    await new Promise((r) => setTimeout(r, 300_000)); // Every 5 min
  }
}

// Drop remote public keys older than 7 days (verify path also TTL-refreshes at 24h)
async function cleanupRemoteKeys() {
  while (true) {
    try {
      const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      await db.deleteFrom("remote_keys").where("fetched_at", "<", cutoff).execute();
    } catch (err) {
      console.error("Remote keys cleanup error:", err);
    }
    await new Promise((r) => setTimeout(r, 3600_000)); // Hourly
  }
}

// Purge first-party analytics events past retention
async function cleanupPageViews() {
  while (true) {
    try {
      const days = Number(process.env.ANALYTICS_RETENTION_DAYS || 90);
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      await db.deleteFrom("page_views").where("created_at", "<", cutoff).execute();
    } catch (err) {
      console.error("Page views cleanup error:", err);
    }
    await new Promise((r) => setTimeout(r, 3600_000));
  }
}

// Publish posts whose scheduled_at is due
async function processScheduledPosts() {
  while (true) {
    try {
      const now = new Date();
      let due: Array<{ id: string; author_id: string; visibility: string }> = [];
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
        // migration not applied yet
        await new Promise((r) => setTimeout(r, 60_000));
        continue;
      }

      let federationEnabled = false;
      try {
        federationEnabled = (await getInstanceSettings()).federation_enabled;
      } catch (err) {
        console.error("[schedule] instance settings unavailable", err);
      }

      for (const row of due) {
        try {
          const published = await db
            .updateTable("posts")
            .set({
              published_at: now,
              scheduled_at: null,
              updated_at: now,
            })
            .where("id", "=", row.id)
            .where("published_at", "is", null)
            .returning(["id", "author_id", "visibility"])
            .executeTakeFirst();
          if (!published) continue;

          console.log(`[schedule] published post ${published.id}`);
          if (!federationEnabled || !activityPubDistribution(published.visibility).deliver) continue;

          const followers = await db
            .selectFrom("followers")
            .select(["inbox_url", "delivery_paused"])
            .where("local_user_id", "=", published.author_id)
            .where("approved", "=", true)
            .execute();
          const uniqueInboxes = [
            ...new Set(followers.filter((f) => !f.delivery_paused).map((f) => f.inbox_url)),
          ];
          const domain = env.INSTANCE_DOMAIN;
          const activityId = `https://${domain}/ap/activities/${crypto.randomUUID()}`;
          for (const inboxUrl of uniqueInboxes) {
            if (await inboxDomainBlocked(inboxUrl)) continue;
            const job: DeliveryJob = {
              activityId,
              userId: published.author_id,
              postId: published.id,
              inboxUrl,
              activityType: "Create",
            };
            await redis.lpush("federation:deliveries", JSON.stringify(job));
          }
        } catch (err) {
          console.error(`[schedule] failed post ${row.id}:`, err);
        }
      }
    } catch (err) {
      console.error("[schedule] loop error:", err);
    }
    await new Promise((r) => setTimeout(r, 30_000));
  }
}

// Container images set WORKER_HEALTH_PORT. Local dev leaves it unset.
startWorkerHealthServer();

// Start workers
processDeliveryJobs();
processRetryJobs();
cleanupReplayCache();
cleanupRemoteKeys();
cleanupPageViews();
processScheduledPosts();
