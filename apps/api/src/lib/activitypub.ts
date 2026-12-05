import crypto from "crypto";
import type { getDb } from "@xlog/db";
import { getInstanceSettings, getPrimaryUser } from "@xlog/db";
import { assertPublicUrl, getActorUrlSync, isHttpUrl, safeFetch, signRequest, fetchRemoteActorInbox } from "@xlog/ap";

/** @deprecated Prefer getPrimaryUser() from @xlog/db */
export async function getPrimaryProfileUser(
  _db?: ReturnType<typeof getDb>
): Promise<{ id: string; username: string } | null> {
  const user = await getPrimaryUser();
  if (!user) return null;
  return { id: user.id, username: user.username };
}

async function requirePublicHttps(raw: string): Promise<string> {
  const url = await assertPublicUrl(raw);
  if (url.protocol !== "https:") {
    throw new Error("ActivityPub URLs must use https");
  }
  return url.href;
}

export async function resolveActorUrl(input: string): Promise<string> {
  if (input.startsWith("http://")) {
    throw new Error("ActivityPub actor URLs must use https");
  }
  if (input.startsWith("https://")) {
    return requirePublicHttps(input);
  }

  const handle = input.replace(/^@/, "");
  const parts = handle.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("Invalid remote handle");
  }

  const [remoteUser, remoteDomain] = parts;
  const webfingerUrl = `https://${remoteDomain}/.well-known/webfinger?resource=acct:${encodeURIComponent(`${remoteUser}@${remoteDomain}`)}`;
  const resp = await safeFetch(webfingerUrl, { maxBytes: 65_536, timeoutMs: 8_000 });
  if (!resp.ok) {
    throw new Error("WebFinger lookup failed");
  }

  const data = await resp.json();
  const selfLink = (data.links || []).find(
    (link: any) => link.rel === "self" && typeof link.href === "string" && isHttpUrl(link.href)
  );
  if (!selfLink) {
    throw new Error("Actor URL not found in WebFinger response");
  }

  const actor = await assertPublicUrl(selfLink.href as string);
  if (actor.protocol !== "https:") {
    throw new Error("ActivityPub actor URLs must use https");
  }
  const fingerHost = new URL(webfingerUrl).hostname.toLowerCase();
  if (actor.hostname.toLowerCase() !== fingerHost) {
    throw new Error("WebFinger actor host does not match the handle domain");
  }
  return actor.href;
}

export async function fetchRemoteActor(
  actorUrl: string,
  opts?: { signerUserId?: string }
): Promise<{
  inbox: string;
  sharedInbox?: string;
  preferredUsername?: string;
}> {
  return fetchRemoteActorInbox(actorUrl, opts);
}

export async function followRemoteActor({
  db,
  localUser,
  remote,
}: {
  db: ReturnType<typeof getDb>;
  localUser: { id: string; username: string };
  remote: string;
}): Promise<{ actor: string; inbox_url: string; accepted: boolean }> {
  const { isDomainBlocked } = await import("./federation-blocks");
  if (await isDomainBlocked(remote)) {
    throw new Error("Remote domain is blocked");
  }
  const remoteActorUrl = await resolveActorUrl(remote);
  const { inbox, sharedInbox } = await fetchRemoteActor(remoteActorUrl, {
    signerUserId: localUser.id,
  });
  const inboxUrl = await requirePublicHttps(sharedInbox || inbox);
  const settings = await getInstanceSettings();
  const actorId = getActorUrlSync(localUser.username, settings.instance_domain);

  const followActivity = {
    "@context": ["https://www.w3.org/ns/activitystreams"],
    id: `https://${settings.instance_domain}/ap/activities/${crypto.randomUUID()}`,
    type: "Follow" as const,
    actor: actorId,
    object: remoteActorUrl,
    to: [remoteActorUrl],
  };

  await db
    .insertInto("following")
    .values({
      id: crypto.randomUUID(),
      local_user_id: localUser.id,
      remote_actor: remoteActorUrl,
      inbox_url: inboxUrl,
      activity_id: followActivity.id,
      accepted: false,
    })
    .onConflict((oc) =>
      oc.columns(["local_user_id", "remote_actor"]).doUpdateSet({
        activity_id: followActivity.id,
        inbox_url: inboxUrl,
        accepted: false,
      })
    )
    .execute();

  const body = JSON.stringify(followActivity);
  const signed = await signRequest({
    method: "POST",
    url: inboxUrl,
    body,
    userId: localUser.id,
  });

  const response = await safeFetch(signed.url, {
    method: signed.method,
    headers: signed.headers,
    body: signed.body,
    followRedirects: false,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Follow delivery failed: ${response.status} ${text.slice(0, 500)}`);
  }

  return { actor: remoteActorUrl, inbox_url: inboxUrl, accepted: false };
}
