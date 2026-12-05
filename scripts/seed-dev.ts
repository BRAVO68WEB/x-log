/**
 * Idempotent local fixture seed.
 *
 * Refuses NODE_ENV=production and any DATABASE_URL whose host is not
 * localhost or 127.0.0.1. Passwords are written only to the gitignored
 * file .seed-credentials.local and are never printed.
 *
 * Usage (from the repo root, with the root .env loaded):
 *   bun run scripts/seed-dev.ts
 */
import { randomBytes } from "crypto";
import { chmodSync, readFileSync, writeFileSync } from "fs";
import path from "path";

const root = path.resolve(import.meta.dir, "..");
const credentialsPath = path.join(root, ".seed-credentials.local");

type Role = "admin" | "author";

type SeedUser = {
  username: string;
  role: Role;
  primary: boolean;
  email: string;
  fullName: string;
  bio: string;
  avatarUrl: string;
  website: string;
  github: string;
};

type SeedPost = {
  key: string;
  author: string;
  title: string;
  summary: string;
  visibility: "public" | "private";
  publish: boolean;
  hashtags: string[];
  markdown: string;
};

type StoredCred = {
  username: string;
  role: Role;
  primary: boolean;
  email: string;
  password: string | null;
};

const USERS: SeedUser[] = [
  {
    username: "mira",
    role: "admin",
    primary: true,
    email: "mira@localhost",
    fullName: "Mira Chen",
    bio: "Harbor engineer. Writes about queues, type systems, and the long way around a bug. Primary author on this local instance.",
    avatarUrl: "https://api.dicebear.com/9.x/lorelei/png?seed=mira-chen",
    website: "https://example.com/mira",
    github: "https://github.com/mira-chen-fixture",
  },
  {
    username: "jules",
    role: "author",
    primary: false,
    email: "jules@localhost",
    fullName: "Jules Okonkwo",
    bio: "Keeps field notes from deploys that almost worked. Likes short posts and honest stack traces.",
    avatarUrl: "https://api.dicebear.com/9.x/lorelei/png?seed=jules-okonkwo",
    website: "https://example.com/jules",
    github: "https://github.com/jules-okonkwo-fixture",
  },
  {
    username: "nico",
    role: "author",
    primary: false,
    email: "nico@localhost",
    fullName: "Nico Alvarez",
    bio: "Photographs piers, weather, and the blue hour. Captions usually arrive a day late.",
    avatarUrl: "https://api.dicebear.com/9.x/lorelei/png?seed=nico-alvarez",
    website: "https://example.com/nico",
    github: "https://github.com/nico-alvarez-fixture",
  },
  {
    username: "ada",
    role: "author",
    primary: false,
    email: "ada@localhost",
    fullName: "Ada Voss",
    bio: "Drafts in the margin. Publishes when the sentence survives a second reading.",
    avatarUrl: "https://api.dicebear.com/9.x/lorelei/png?seed=ada-voss",
    website: "https://example.com/ada",
    github: "https://github.com/ada-voss-fixture",
  },
];

const POSTS: SeedPost[] = [
  {
    key: "harbor-wall",
    author: "mira",
    title: "Notes from the harbor wall",
    summary: "A long note on queues, diagrams, and the tide chart I keep next to the deploy log.",
    visibility: "public",
    publish: true,
    hashtags: ["harbor", "queues", "notes"],
    markdown: `# Notes from the harbor wall

The wall is a good place to think about backpressure. Boats do not arrive on a schedule that matches the cranes, and pretending otherwise just moves the wait into a channel you cannot see.

## What the chart actually says

A queue is a promise about order, not about time. When I sketch one I include three things:

1. Who is allowed to enqueue.
2. What happens when the bound is hit.
3. Which observer is allowed to lie about the depth.

\`\`\`ts
type Job = { id: string; enqueuedAt: number };

export function admit(queue: Job[], job: Job, bound: number): Job[] {
  if (queue.length >= bound) {
    throw new Error("harbor is full; come back on the next tide");
  }
  return [...queue, job];
}
\`\`\`

## A picture of the pier

![Wooden pier in low light](https://picsum.photos/id/1015/1200/700)

## How the work moves

\`\`\`mermaid
graph TD
  A[Draft] --> B[Review on the wall]
  B --> C{Bound hit?}
  C -->|no| D[Published]
  C -->|yes| E[Wait]
  E --> B
\`\`\`

The mermaid diagram is the part I trust least. The tide chart is still paper.
`,
  },
  {
    key: "checksum",
    author: "mira",
    title: "A checksum is not a backup",
    summary: "Short reminder that integrity and recovery are different chores.",
    visibility: "public",
    publish: true,
    hashtags: ["backups", "notes"],
    markdown: `A checksum tells you the bytes you still have are the bytes you wrote down.

It does not bring back the disk that went into the harbor. Copy the thing, then check the copy, then leave the copy somewhere the first failure cannot reach.

I relearn this every winter.
`,
  },
  {
    key: "tuesday-deploy",
    author: "jules",
    title: "Tuesday deploy",
    summary: "The short version of a deploy that finished one retry later than planned.",
    visibility: "public",
    publish: true,
    hashtags: ["deploys", "fieldnotes"],
    markdown: `Shipped on the second try. The first try forgot that the worker reads the same clock as the API only when both processes were started after the migration.

Nothing dramatic. The log line I wanted was there the second time.
`,
  },
  {
    key: "stack-trace",
    author: "jules",
    title: "Reading a stack trace out loud",
    summary: "A medium note on saying the frame names before changing anything.",
    visibility: "public",
    publish: true,
    hashtags: ["debugging", "fieldnotes"],
    markdown: `## Read it out loud

I read the top frame, then the one that belongs to us, then I stop. The rest is usually the framework being polite.

\`\`\`text
TypeError: Cannot read properties of undefined (reading 'inbox')
    at deliver (worker/delivery.ts:88)
    at processJob (worker/index.ts:60)
\`\`\`

If I cannot say what \`inbox\` was supposed to be, I am not ready to edit the function. Today it was a follower row whose delivery was paused on purpose. The worker was right to skip it. I was wrong to be surprised.
`,
  },
  {
    key: "blue-hour",
    author: "nico",
    title: "Blue hour on the pier",
    summary: "One photograph and a caption that fits on a napkin.",
    visibility: "public",
    publish: true,
    hashtags: ["photography", "harbor"],
    markdown: `The lamps come on before the sky gives up.

![Pier at blue hour](https://picsum.photos/id/1016/1200/800)

I metered for the water and let the lamps clip. That is the whole note.
`,
  },
  {
    key: "film-not-filters",
    author: "nico",
    title: "Film, not filters",
    summary: "Why the contact sheet still earns a place next to the export.",
    visibility: "public",
    publish: true,
    hashtags: ["photography", "process"],
    markdown: `## Contact sheet first

The export is the sentence. The contact sheet is the conversation I had with myself before I picked one frame.

I keep both. The sheet shows the three pictures I almost preferred, including the one where a gull ruined the horizon and I was briefly convinced that was the point.

It was not the point. The quieter frame was.
`,
  },
  {
    key: "margin-notes",
    author: "ada",
    title: "Margin notes",
    summary: "A short published note about leaving the draft in the margin.",
    visibility: "public",
    publish: true,
    hashtags: ["writing", "drafts"],
    markdown: `The margin is where the honest version lives for a day. If it still sounds like me tomorrow morning, it can have a title.
`,
  },
  {
    key: "queue-lies",
    author: "jules",
    title: "Three ways a queue lies to you",
    summary: "Depth, age, and fairness are three different stories.",
    visibility: "public",
    publish: true,
    hashtags: ["queues", "deploys"],
    markdown: `## Depth

A depth of zero can mean idle, or it can mean the consumer crashed and the producer gave up. Look at the last successful delivery before you celebrate.

## Age

The oldest job is the one that matters. An average age hides a single letter stuck at the bottom since Thursday.

## Fairness

Round-robin across inboxes feels fair until one inbox is paused and the worker keeps offering it the turn. Skipping a paused follower is not rude. It is the only way the other inboxes move.

I wrote the third one down after watching a local fixture do exactly that.
`,
  },
  {
    key: "winter-index",
    author: "mira",
    title: "Untitled: winter index",
    summary: "Draft. Not ready to publish.",
    visibility: "public",
    publish: false,
    hashtags: ["drafts", "harbor"],
    markdown: `## Still collecting

- tide times for the week the crane was down
- the paragraph about checksums, which might belong in the other note
- a better photograph than the one Nico already published

Do not publish this until the list is shorter than the prose.
`,
  },
  {
    key: "build-sketch",
    author: "ada",
    title: "Sketch: the build",
    summary: "Draft with a diagram I do not trust yet.",
    visibility: "public",
    publish: false,
    hashtags: ["drafts", "diagrams"],
    markdown: `A sketch, not a post.

\`\`\`mermaid
graph LR
  S[Seed] --> M[Migrate]
  M --> A[API]
  A --> W[Web]
\`\`\`

The arrows are in the right order. The words around them are not.
`,
  },
  {
    key: "captions-pending",
    author: "nico",
    title: "Captions I have not written",
    summary: "Draft list of frames still waiting on words.",
    visibility: "public",
    publish: false,
    hashtags: ["drafts", "photography"],
    markdown: `Frames without captions:

1. Rain on the lens, which I may discard.
2. Jules' notebook, if they say I may use it.
3. The empty chair at the end of the pier.

Leave this as a draft.
`,
  },
  {
    key: "rehearsal",
    author: "ada",
    title: "Rehearsal notes",
    summary: "Published as private. The schema treats private as followers-only and does not fan it out.",
    visibility: "private",
    publish: true,
    hashtags: ["private", "writing"],
    markdown: `These notes stay off the public feed.

The reading is Thursday. I am still deciding whether the harbor paragraph belongs in Mira's essay or in this one. Until then, this post is private: visible to the author and to admins, and not delivered to inboxes.

If you found this while logged in as Ada, that is the point.
`,
  },
];

function scrub(err: unknown): string {
  const msg = err instanceof Error ? err.stack || err.message : String(err);
  return msg.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgres://[redacted]");
}

function assertSafeToSeed(): void {
  if (process.env.NODE_ENV === "production") {
    console.error("Refusing to seed: NODE_ENV=production");
    process.exit(1);
  }
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    console.error("Refusing to seed: DATABASE_URL is missing");
    process.exit(1);
  }
  let host = "";
  try {
    host = new URL(raw).hostname;
  } catch {
    console.error("Refusing to seed: DATABASE_URL is not a valid URL");
    process.exit(1);
  }
  if (host !== "localhost" && host !== "127.0.0.1") {
    console.error(`Refusing to seed: DATABASE_URL host is not local (${host})`);
    process.exit(1);
  }
}

function loadCreds(): Map<string, StoredCred> {
  const map = new Map<string, StoredCred>();
  try {
    const parsed = JSON.parse(readFileSync(credentialsPath, "utf8")) as { users?: StoredCred[] };
    for (const row of parsed.users || []) {
      if (row?.username) map.set(row.username, row);
    }
  } catch {
    /* first run */
  }
  return map;
}

function saveCreds(creds: Map<string, StoredCred>): void {
  const users = USERS.map((user) => {
    const row = creds.get(user.username);
    return {
      username: user.username,
      role: user.role,
      primary: user.primary,
      email: user.email,
      password: row?.password ?? null,
    };
  });
  writeFileSync(
    credentialsPath,
    JSON.stringify(
      {
        note: "Local seed passwords. Gitignored. Do not commit or print.",
        users,
      },
      null,
      2
    ) + "\n",
    { mode: 0o600 }
  );
  chmodSync(credentialsPath, 0o600);
}

function actorUrl(domain: string, username: string): string {
  return `https://${domain}/ap/users/${username}`;
}

function inboxUrl(domain: string, username: string): string {
  return `https://${domain}/ap/users/${username}/inbox`;
}

async function main(): Promise<void> {
  assertSafeToSeed();

  const { clearInstanceSettingsCache, getDb } = await import("@xlog/db");
  const { createLocalAuthor } = await import("../apps/api/src/lib/local-users");
  const { createPost, publishPost } = await import("../apps/api/src/services/posts");
  const { getEnv } = await import("@xlog/config");

  const env = getEnv();
  const domain = env.INSTANCE_DOMAIN;
  const db = getDb();
  const creds = loadCreds();

  const settingsValues = {
    instance_name: env.INSTANCE_NAME || "x-log",
    instance_description: "Local development instance",
    instance_domain: domain,
    open_registrations: true,
    admin_email: "mira@localhost",
    smtp_url: null,
    federation_enabled: false,
    following_enabled: true,
    use_profile_as_landing: false,
    theme_id: "system" as const,
    ai_base_url: null,
    ai_api_key: null,
    ai_model: null,
    ai_max_tokens: null,
    ai_temperature: null,
    updated_at: new Date(),
  };

  const existingSettings = await db
    .selectFrom("instance_settings")
    .select("id")
    .where("id", "=", 1)
    .executeTakeFirst();

  if (!existingSettings) {
    await db
      .insertInto("instance_settings")
      .values({ id: 1, primary_user_id: null, ...settingsValues })
      .execute();
    console.log("created instance_settings");
  } else {
    await db.updateTable("instance_settings").set(settingsValues).where("id", "=", 1).execute();
    console.log("updated instance_settings");
  }
  clearInstanceSettingsCache();

  const ids = new Map<string, string>();

  for (const user of USERS) {
    const existing = await db
      .selectFrom("users")
      .select(["id", "role"])
      .where("username", "=", user.username)
      .executeTakeFirst();

    let userId = existing?.id;
    if (!userId) {
      const prior = creds.get(user.username);
      const password = prior?.password || randomBytes(18).toString("base64url");
      creds.set(user.username, {
        username: user.username,
        role: user.role,
        primary: user.primary,
        email: user.email,
        password,
      });
      saveCreds(creds);
      const created = await createLocalAuthor({
        username: user.username,
        password,
        email: user.email,
        role: user.role,
        fullName: user.fullName,
      });
      userId = created.id;
      console.log(`created user ${user.username} role=${user.role}`);
    } else {
      if (!creds.get(user.username)?.password) {
        creds.set(user.username, {
          username: user.username,
          role: user.role,
          primary: user.primary,
          email: user.email,
          password: null,
        });
        saveCreds(creds);
      }
      await db
        .updateTable("users")
        .set({
          role: user.role,
          email: user.email,
          is_active: true,
          email_verified: true,
          updated_at: new Date(),
        })
        .where("id", "=", userId)
        .execute();
      console.log(`kept user ${user.username} role=${user.role}`);
    }

    ids.set(user.username, userId);

    await db
      .updateTable("user_profiles")
      .set({
        full_name: user.fullName,
        bio: user.bio,
        avatar_url: user.avatarUrl,
        social_website: user.website,
        social_github: user.github,
      })
      .where("user_id", "=", userId)
      .execute();
  }

  const miraId = ids.get("mira");
  if (!miraId) throw new Error("primary user mira was not created");
  await db
    .updateTable("instance_settings")
    .set({ primary_user_id: miraId, updated_at: new Date() })
    .where("id", "=", 1)
    .execute();
  clearInstanceSettingsCache();
  console.log("primary user set to mira");

  const publishedIds: string[] = [];

  for (const post of POSTS) {
    const authorId = ids.get(post.author);
    if (!authorId) throw new Error(`missing author ${post.author}`);
    const actor = { id: authorId, username: post.author, role: USERS.find((u) => u.username === post.author)?.role };

    let row = await db
      .selectFrom("posts")
      .select(["id", "published_at", "visibility"])
      .where("author_id", "=", authorId)
      .where("client_request_id", "=", post.key)
      .executeTakeFirst();

    if (!row) {
      const created = await createPost(actor, {
        title: post.title,
        content_markdown: post.markdown,
        summary: post.summary,
        hashtags: post.hashtags,
        visibility: post.visibility,
        client_request_id: post.key,
      });
      row = {
        id: created.id,
        published_at: created.published_at,
        visibility: post.visibility,
      };
      console.log(`created post ${post.key} id=${created.id}`);
    } else if (row.visibility !== post.visibility) {
      await db
        .updateTable("posts")
        .set({ visibility: post.visibility, updated_at: new Date() })
        .where("id", "=", row.id)
        .execute();
      row = { ...row, visibility: post.visibility };
    }

    if (post.publish && !row.published_at) {
      await publishPost(actor, row.id);
      console.log(`published post ${post.key} id=${row.id} visibility=${post.visibility}`);
    } else {
      console.log(
        `kept post ${post.key} id=${row.id} publish=${post.publish} visibility=${post.visibility}`
      );
    }

    for (const tag of post.hashtags) {
      const normalized = tag.toLowerCase();
      const have = await db
        .selectFrom("post_hashtags")
        .select("tag")
        .where("post_id", "=", row.id)
        .where("tag", "=", normalized)
        .executeTakeFirst();
      if (!have) {
        await db
          .insertInto("post_hashtags")
          .values({ post_id: row.id, tag: normalized })
          .execute();
      }
    }

    if (post.publish && post.visibility === "public") publishedIds.push(row.id);
    if (post.key === "rehearsal") console.log(`private post id=${row.id}`);
    if (post.key === "harbor-wall") console.log(`sample public post id=${row.id}`);
  }

  const edges: Array<[string, string]> = [
    ["jules", "mira"],
    ["nico", "mira"],
    ["mira", "jules"],
    ["ada", "nico"],
  ];

  for (const [from, to] of edges) {
    const fromId = ids.get(from)!;
    const toId = ids.get(to)!;
    const remote = actorUrl(domain, to);
    const existingFollow = await db
      .selectFrom("following")
      .select("id")
      .where("local_user_id", "=", fromId)
      .where("remote_actor", "=", remote)
      .executeTakeFirst();
    if (!existingFollow) {
      await db
        .insertInto("following")
        .values({
          id: crypto.randomUUID(),
          local_user_id: fromId,
          remote_actor: remote,
          inbox_url: inboxUrl(domain, to),
          activity_id: `https://${domain}/ap/activities/seed-follow-${from}-${to}`,
          accepted: true,
        })
        .execute();
      console.log(`follow ${from} -> ${to}`);
    }

    const followerActor = actorUrl(domain, from);
    const existingFollower = await db
      .selectFrom("followers")
      .select("id")
      .where("local_user_id", "=", toId)
      .where("remote_actor", "=", followerActor)
      .executeTakeFirst();
    if (!existingFollower) {
      await db
        .insertInto("followers")
        .values({
          id: crypto.randomUUID(),
          local_user_id: toId,
          remote_actor: followerActor,
          inbox_url: inboxUrl(domain, from),
          remote_username: from,
          remote_domain: domain,
          approved: true,
          delivery_paused: false,
        })
        .execute();
    }
  }

  const remoteActor = "https://social.example/users/river";
  const paused = await db
    .selectFrom("followers")
    .select("id")
    .where("local_user_id", "=", miraId)
    .where("remote_actor", "=", remoteActor)
    .executeTakeFirst();
  if (!paused) {
    await db
      .insertInto("followers")
      .values({
        id: crypto.randomUUID(),
        local_user_id: miraId,
        remote_actor: remoteActor,
        inbox_url: "https://social.example/inbox",
        remote_username: "river",
        remote_domain: "social.example",
        approved: true,
        delivery_paused: true,
        delivery_paused_at: new Date(),
        delivery_paused_reason: "fixture: remote inbox paused",
      })
      .execute();
    console.log("remote follower river delivery_paused=true");
  } else {
    await db
      .updateTable("followers")
      .set({
        delivery_paused: true,
        delivery_paused_at: new Date(),
        delivery_paused_reason: "fixture: remote inbox paused",
      })
      .where("id", "=", paused.id)
      .execute();
    console.log("remote follower river already paused");
  }

  saveCreds(creds);
  console.log(`credentials file ${credentialsPath}`);
  console.log(`public published count ${publishedIds.length}`);
  console.log("seed complete");
  process.exit(0);
}

main().catch((err) => {
  console.error("seed failed:", scrub(err));
  process.exit(1);
});
