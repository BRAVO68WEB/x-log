import Redis from "ioredis";
import { getEnv } from "@xlog/config";
import { getDb } from "@xlog/db";
import { isDomainBlocked } from "./federation-blocks";

const env = getEnv();
let redis: Redis | null = null;

export function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(env.REDIS_URL);
  }
  return redis;
}

export interface DeliveryJob {
  activityId: string;
  userId: string;
  postId: string;
  inboxUrl: string;
  activityType?: "Create" | "Update" | "Delete" | "Like" | "Undo";
  activityJson?: string;
}

export async function enqueueDelivery(job: DeliveryJob): Promise<void> {
  const r = getRedis();
  await r.lpush("federation:deliveries", JSON.stringify(job));
}

export async function enqueueDeliveriesToFollowers(
  userId: string,
  postId: string,
  activityId: string,
  activityType: "Create" | "Update" | "Delete" | "Like" | "Undo",
  domain: string,
  activityJson?: string
): Promise<void> {
  const db = getDb();

  const followers = await db
    .selectFrom("followers")
    .select(["inbox_url", "delivery_paused"])
    .where("local_user_id", "=", userId)
    .where("approved", "=", true)
    .execute();

  const uniqueInboxes = [
    ...new Set(followers.filter((f) => !f.delivery_paused).map((f) => f.inbox_url)),
  ];
  const blockedByHost = new Map<string, boolean>();

  for (const inboxUrl of uniqueInboxes) {
    let host = "";
    try {
      host = new URL(inboxUrl).hostname.toLowerCase();
    } catch {
      console.warn(`[federation] skip delivery with invalid inbox=${inboxUrl}`);
      continue;
    }
    let blocked = blockedByHost.get(host);
    if (blocked === undefined) {
      try {
        blocked = await isDomainBlocked(inboxUrl);
      } catch (err) {
        console.error("[federation] blocklist check failed; skipping inbox", err);
        blocked = true;
      }
      blockedByHost.set(host, blocked);
    }
    if (blocked) {
      console.warn(`[federation] skip delivery to blocked domain inbox=${inboxUrl}`);
      continue;
    }

    await enqueueDelivery({
      activityId,
      userId,
      postId,
      inboxUrl,
      activityType,
      activityJson,
    });
  }
}
