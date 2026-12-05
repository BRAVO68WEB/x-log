import { Hono } from "hono";
import { describeRoute, resolver, validator } from "hono-openapi";
import { z } from "zod";
import { ProfileResponseSchema, ProfileUpdateSchema } from "@xlog/validation";
import { getDb, getInstanceSettings } from "@xlog/db";
import { getActorUrlSync } from "@xlog/ap";
import { sessionMiddleware, requireAuth } from "../middleware/session";
import { followRemoteActor } from "../lib/activitypub";
import { sealSecret } from "../lib/seal-secret";

export const profilesRoutes = new Hono().use("*", sessionMiddleware);

profilesRoutes.get(
  "/:username",
  describeRoute({
    description: "Get user profile",
    tags: ["profiles"],
    responses: {
      200: {
        description: "Profile",
        content: {
          "application/json": {
            schema: resolver(ProfileResponseSchema),
          },
        },
      },
      404: {
        description: "Profile not found",
      },
    },
  }),
  validator(
    "param",
    z.object({
      username: z.string(),
    })
  ),
  async (c) => {
    const { username } = c.req.valid("param");
    const db = getDb();

    const user = await db
      .selectFrom("users")
      .innerJoin("user_profiles", "user_profiles.user_id", "users.id")
      .select([
        "users.username",
        "user_profiles.full_name",
        "user_profiles.bio",
        "user_profiles.social_github",
        "user_profiles.social_x",
        "user_profiles.social_youtube",
        "user_profiles.social_reddit",
        "user_profiles.social_linkedin",
        "user_profiles.social_website",
        "user_profiles.support_url",
        "user_profiles.support_text",
        "user_profiles.avatar_url",
        "user_profiles.banner_url",
        "user_profiles.nostr_pubkey",
        "user_profiles.nostr_privkey",
      ])
      .where("users.username", "=", username)
      .executeTakeFirst();

    if (!user) {
      return c.json({ error: "Profile not found" }, 404);
    }

    const settings = await getInstanceSettings();
    const actorUrl = getActorUrlSync(username, settings.instance_domain);

    const { nostr_privkey, ...rest } = user;
    return c.json({
      ...rest,
      has_nostr_privkey: !!nostr_privkey,
      instance_domain: settings.instance_domain,
      actor_url: actorUrl,
    });
  }
);

profilesRoutes.get(
  "/:username/followers",
  describeRoute({
    description: "List followers of a local user",
    tags: ["profiles"],
    responses: {
      200: {
        description: "Followers",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                items: z.array(
                  z.object({
                    id: z.string(),
                    remote_actor: z.string(),
                    remote_username: z.string().nullable(),
                    remote_domain: z.string().nullable(),
                    handle: z.string(),
                    inbox_url: z.string(),
                    approved: z.boolean(),
                    delivery_paused: z.boolean(),
                    created_at: z.string(),
                  })
                ),
              })
            ),
          },
        },
      },
      404: { description: "User not found" },
    },
  }),
  validator("param", z.object({ username: z.string() })),
  async (c) => {
    const { username } = c.req.valid("param");
    const db = getDb();

    const user = await db
      .selectFrom("users")
      .select(["id"])
      .where("username", "=", username)
      .executeTakeFirst();

    if (!user) return c.json({ error: "User not found" }, 404);

    const rows = await db
      .selectFrom("followers")
      .select([
        "id",
        "remote_actor",
        "remote_username",
        "remote_domain",
        "inbox_url",
        "approved",
        "delivery_paused",
        "created_at",
      ])
      .where("local_user_id", "=", user.id)
      .orderBy("created_at", "desc")
      .limit(200)
      .execute();

    return c.json({
      items: rows.map((r) => {
        const domain = r.remote_domain || new URL(r.remote_actor).hostname;
        const name = r.remote_username || r.remote_actor.split("/").pop() || "unknown";
        return {
          id: r.id,
          remote_actor: r.remote_actor,
          remote_username: r.remote_username,
          remote_domain: r.remote_domain,
          handle: `@${name}@${domain}`,
          inbox_url: r.inbox_url,
          approved: r.approved,
          delivery_paused: r.delivery_paused,
          created_at: r.created_at.toISOString(),
        };
      }),
    });
  }
);

profilesRoutes.patch(
  "/:username/followers/:id",
  requireAuth,
  describeRoute({
    description: "Pause or resume outbound delivery to one follower inbox",
    tags: ["profiles"],
    responses: {
      200: { description: "Updated" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
      404: { description: "Follower not found" },
    },
  }),
  validator("param", z.object({ username: z.string(), id: z.string().uuid() })),
  validator(
    "json",
    z.object({
      delivery_paused: z.boolean(),
      reason: z.string().max(200).optional(),
    })
  ),
  async (c) => {
    const sessionUser = c.get("user");
    if (!sessionUser) return c.json({ error: "Unauthorized" }, 401);
    const { username, id } = c.req.valid("param");
    const body = c.req.valid("json");
    const db = getDb();
    const owner = await db
      .selectFrom("users")
      .select(["id"])
      .where("username", "=", username)
      .executeTakeFirst();
    if (!owner) return c.json({ error: "User not found" }, 404);
    if (owner.id !== sessionUser.id && sessionUser.role !== "admin") {
      return c.json({ error: "Forbidden" }, 403);
    }
    const now = new Date();
    const updated = await db
      .updateTable("followers")
      .set({
        delivery_paused: body.delivery_paused,
        delivery_paused_at: body.delivery_paused ? now : null,
        delivery_paused_reason: body.delivery_paused ? body.reason || "manual" : null,
      })
      .where("id", "=", id)
      .where("local_user_id", "=", owner.id)
      .returning(["id", "delivery_paused"])
      .executeTakeFirst();
    if (!updated) return c.json({ error: "Follower not found" }, 404);
    return c.json({ id: updated.id, delivery_paused: updated.delivery_paused });
  }
);

profilesRoutes.get(
  "/:username/following",
  describeRoute({
    description: "List accounts a local user is following",
    tags: ["profiles"],
    responses: {
      200: {
        description: "Following",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                items: z.array(
                  z.object({
                    remote_actor: z.string(),
                    remote_username: z.string().nullable(),
                    remote_domain: z.string().nullable(),
                    handle: z.string(),
                    inbox_url: z.string(),
                    activity_id: z.string(),
                    accepted: z.boolean(),
                    created_at: z.string(),
                  })
                ),
              })
            ),
          },
        },
      },
      404: { description: "User not found" },
    },
  }),
  validator("param", z.object({ username: z.string() })),
  async (c) => {
    const settings = await getInstanceSettings();
    if (!settings.following_enabled) {
      return c.json({ items: [] });
    }

    const { username } = c.req.valid("param");
    const db = getDb();

    const user = await db
      .selectFrom("users")
      .select(["id"])
      .where("username", "=", username)
      .executeTakeFirst();

    if (!user) return c.json({ error: "User not found" }, 404);

    const rows = await db
      .selectFrom("following")
      .select(["remote_actor", "inbox_url", "activity_id", "accepted", "created_at"])
      .where("local_user_id", "=", user.id)
      .orderBy("created_at", "desc")
      .limit(200)
      .execute();

    return c.json({
      items: rows.map((r) => {
        let username = "unknown";
        let domain: string | null = null;
        try {
          const parsed = new URL(r.remote_actor);
          username = parsed.pathname.split("/").filter(Boolean).pop() || "unknown";
          domain = parsed.hostname;
        } catch {
          domain = null;
        }
        return {
          remote_actor: r.remote_actor,
          remote_username: username,
          remote_domain: domain,
          handle: domain ? `@${username}@${domain}` : r.remote_actor,
          inbox_url: r.inbox_url,
          activity_id: r.activity_id,
          accepted: r.accepted,
          created_at: r.created_at.toISOString(),
        };
      }),
    });
  }
);

profilesRoutes.post(
  "/:username/follow",
  describeRoute({
    description: "Follow a remote ActivityPub actor",
    tags: ["profiles"],
    responses: {
      202: {
        description: "Follow request sent",
        content: {
          "application/json": {
            schema: resolver(z.object({ success: z.boolean(), actor: z.string() })),
          },
        },
      },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
    },
  }),
  validator(
    "param",
    z.object({
      username: z.string(),
    })
  ),
  validator(
    "json",
    z.object({
      remote: z.string(), // actor URL or @user@domain
    })
  ),
  requireAuth,
  async (c) => {
    const settings = await getInstanceSettings();
    if (!settings.following_enabled) {
      return c.json({ error: "Following is currently disabled" }, 403);
    }

    const currentUser = c.get("user")!;
    const { username } = c.req.valid("param");
    const { remote } = c.req.valid("json");
    const db = getDb();

    // Authorization: only the profile owner or admin can initiate follow
    const user = await db
      .selectFrom("users")
      .select(["id", "username"])
      .where("username", "=", username)
      .executeTakeFirst();

    if (!user) {
      return c.json({ error: "User not found" }, 404);
    }

    if (user.id !== currentUser.id && currentUser.role !== "admin") {
      return c.json({ error: "Forbidden" }, 403);
    }

    try {
      const result = await followRemoteActor({
        db,
        localUser: user,
        remote,
      });
      return c.json({ success: true, actor: result.actor }, 202);
    } catch (error) {
      return c.json({ error: String(error) }, 400);
    }
  }
);

profilesRoutes.patch(
  "/:username",
  describeRoute({
    description: "Update user profile",
    tags: ["profiles"],
    responses: {
      200: {
        description: "Profile updated",
        content: {
          "application/json": {
            schema: resolver(ProfileResponseSchema),
          },
        },
      },
    },
  }),
  validator(
    "param",
    z.object({
      username: z.string(),
    })
  ),
  validator("json", ProfileUpdateSchema),
  requireAuth,
  async (c) => {
    const currentUser = c.get("user")!;
    const { username } = c.req.valid("param");
    const data = c.req.valid("json");
    const db = getDb();

    // Check authorization
    const user = await db
      .selectFrom("users")
      .select("id")
      .where("username", "=", username)
      .executeTakeFirst();

    if (!user) {
      return c.json({ error: "User not found" }, 404);
    }

    if (user.id !== currentUser.id && currentUser.role !== "admin") {
      return c.json({ error: "Forbidden" }, 403);
    }

    const patch = { ...data };
    if (typeof patch.nostr_privkey === "string" && patch.nostr_privkey.length > 0) {
      patch.nostr_privkey = sealSecret(patch.nostr_privkey);
    }
    await db.updateTable("user_profiles").set(patch).where("user_id", "=", user.id).execute();

    const updated = await db
      .selectFrom("users")
      .innerJoin("user_profiles", "user_profiles.user_id", "users.id")
      .select([
        "users.username",
        "user_profiles.full_name",
        "user_profiles.bio",
        "user_profiles.social_github",
        "user_profiles.social_x",
        "user_profiles.social_youtube",
        "user_profiles.social_reddit",
        "user_profiles.social_linkedin",
        "user_profiles.social_website",
        "user_profiles.support_url",
        "user_profiles.support_text",
        "user_profiles.avatar_url",
        "user_profiles.banner_url",
        "user_profiles.nostr_pubkey",
        "user_profiles.nostr_privkey",
      ])
      .where("users.username", "=", username)
      .executeTakeFirst();

    const { nostr_privkey: _, ...rest } = updated!;
    return c.json({ ...rest, has_nostr_privkey: !!updated!.nostr_privkey });
  }
);
