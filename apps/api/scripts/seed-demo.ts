#!/usr/bin/env bun
/**
 * Local demo seed. Fills a development database so the web UI has authors,
 * posts, follows, and the other surfaces to render.
 *
 *   dotenv run -q -- bun apps/api/scripts/seed-demo.ts
 *   dotenv run -q -- bun apps/api/scripts/seed-demo.ts --force
 *
 * Every account uses the same development password (printed once at the end).
 * Do not run this against a database you care about.
 */

import { mkdirSync, writeFileSync } from "fs";
import { generateKeyPairSync, createHash, randomUUID } from "crypto";
import { join } from "path";
import bcrypt from "bcryptjs";
import { getDb } from "@xlog/db";
import { getEnv } from "@xlog/config";
import { generateId } from "@xlog/snowflake";

const PASSWORD = "admin123";
const USERNAMES = [
  "mira",
  "admin",
  "jules",
  "nico",
  "ada",
  "leo",
  "sena",
  "rowan",
  "priya",
  "quinn",
] as const;

type Role = "admin" | "author" | "reader";
type Kind = "public" | "short" | "draft" | "scheduled" | "unlisted" | "private";

const PEOPLE: Array<{
  username: (typeof USERNAMES)[number];
  fullName: string;
  role: Role;
  bio: string;
  initials: string;
  ink: string;
  paper: string;
  mark: string;
  github?: string;
  website?: string;
  x?: string;
  youtube?: string;
  reddit?: string;
  linkedin?: string;
  support?: string;
}> = [
  {
    username: "mira",
    fullName: "Mira Chen",
    role: "admin",
    bio: "Editor of Northwind. Writes letters about harbors, print, and the long way around.",
    initials: "MC",
    ink: "#1b1140",
    paper: "#f4e7c5",
    mark: "#e36a4a",
    github: "https://github.com/mira-chen",
    website: "https://example.org/mira",
    x: "https://example.org/@mira",
    youtube: "https://example.org/mira/readings",
    reddit: "https://example.org/r/northwind",
    linkedin: "https://example.org/in/mira-chen",
    support: "https://example.org/mira/support",
  },
  {
    username: "admin",
    fullName: "Ivo Lang",
    role: "admin",
    bio: "Keeps the desk: drafts, schedules, corrections, and the house style.",
    initials: "IL",
    ink: "#1a1a1a",
    paper: "#f6f1e7",
    mark: "#f54e00",
    github: "https://github.com/ivo-lang",
    website: "https://example.org/desk",
  },
  {
    username: "jules",
    fullName: "Jules Okonkwo",
    role: "author",
    bio: "Prints at the edge of the map. Threads, rooms, and windows left open.",
    initials: "JO",
    ink: "#143028",
    paper: "#efe6d2",
    mark: "#c4552a",
    github: "https://github.com/jules-okonkwo",
    website: "https://example.org/jules",
    x: "https://example.org/@jules",
  },
  {
    username: "nico",
    fullName: "Nico Alvarez",
    role: "author",
    bio: "Night trains, quiet software, and archives that fit in a coat.",
    initials: "NA",
    ink: "#14181f",
    paper: "#d7e4f2",
    mark: "#e7b15a",
    github: "https://github.com/nico-alvarez",
    website: "https://example.org/nico",
    linkedin: "https://example.org/in/nico-alvarez",
  },
  {
    username: "ada",
    fullName: "Ada Voss",
    role: "author",
    bio: "Garden inventories and public notebooks. Soil, type, and patience.",
    initials: "AV",
    ink: "#3a1020",
    paper: "#f3e6dc",
    mark: "#d4a24c",
    website: "https://example.org/ada",
    youtube: "https://example.org/ada/garden",
  },
  {
    username: "leo",
    fullName: "Leo Park",
    role: "author",
    bio: "Repair logs and tools that stay out of the way.",
    initials: "LP",
    ink: "#0e1a2b",
    paper: "#d5eef8",
    mark: "#f0b429",
    github: "https://github.com/leo-park",
    website: "https://example.org/leo",
  },
  {
    username: "sena",
    fullName: "Sena Idris",
    role: "author",
    bio: "Dispatches from the reading room. Borrowed lamps, shared shelves.",
    initials: "SI",
    ink: "#3d2418",
    paper: "#f6e7c1",
    mark: "#efe7da",
    website: "https://example.org/sena",
    x: "https://example.org/@sena",
    reddit: "https://example.org/r/reading-room",
  },
  {
    username: "rowan",
    fullName: "Rowan Hale",
    role: "author",
    bio: "Weather for the walk home. Maps that admit they are wrong.",
    initials: "RH",
    ink: "#1c2430",
    paper: "#e7f6ef",
    mark: "#f4f7f8",
    github: "https://github.com/rowan-hale",
    website: "https://example.org/rowan",
  },
  {
    username: "priya",
    fullName: "Priya Nair",
    role: "author",
    bio: "The other shelf. Notes toward a slower feed.",
    initials: "PN",
    ink: "#2a1430",
    paper: "#f8d7e3",
    mark: "#f4b342",
    website: "https://example.org/priya",
    linkedin: "https://example.org/in/priya-nair",
    youtube: "https://example.org/priya/shelf",
  },
  {
    username: "quinn",
    fullName: "Quinn Berg",
    role: "reader",
    bio: "Reads everything. Posts nothing. Bookmarks the paragraphs worth keeping.",
    initials: "QB",
    ink: "#2c2824",
    paper: "#f3efe6",
    mark: "#c9b79c",
    website: "https://example.org/quinn",
  },
];

/** author, kind, title, summary, tags */
const PIECES: Array<[string, Kind, string, string, string]> = [
  ["mira", "public", "The long way around the inlet", "A walk that refuses the shortcut, and what the extra distance is for.", "harbor,letters"],
  ["mira", "public", "Margin notes for a small press", "How a one-room press decides what is worth the ink.", "print,notes"],
  ["mira", "public", "What the morning boat carried", "Cargo, rumor, and one crate nobody would claim.", "harbor,notes"],
  ["mira", "public", "A colophon for noisy readers", "The last page should tell you who set the type.", "print,letters"],
  ["mira", "public", "Letters that arrive out of order", "Federation delays, paper delays, and reading the stack backwards.", "fediverse,letters"],
  ["mira", "public", "The desk lamp and the tide", "Working after dark while the water does its own editing.", "harbor,night"],
  ["jules", "public", "Printing at the edge of the map", "The sheet that runs off the edge is still a sheet.", "print,maps"],
  ["jules", "public", "Three rooms, one window", "A thread about how a thought moves through a house.", "threads,rooms"],
  ["jules", "public", "How a thread holds a thought", "First room: say the thing before you decorate it.", "threads,notes"],
  ["jules", "public", "The second room was a hallway", "Second room: cut everything that only explains the first.", "threads,notes"],
  ["jules", "public", "We left the window open", "Third room: stop when the air changes.", "threads,rooms"],
  ["nico", "public", "Night train, page 40", "The chapter that only makes sense between stations.", "night,travel"],
  ["nico", "public", "A recipe for quiet software", "Fewer screens, named functions, and a log you can read aloud.", "tools,notes"],
  ["nico", "public", "The archive that fits in a coat", "What to keep when you cannot take the filing cabinet.", "archive,travel"],
  ["nico", "public", "Field marks on the platform", "A notebook method for places you will not visit twice.", "travel,notes"],
  ["ada", "public", "Garden inventory, late autumn", "What is still fruiting, and what we pretend is ornamental.", "garden,notes"],
  ["ada", "public", "On keeping a public notebook", "Write so a stranger can enter on any page.", "notes,letters"],
  ["ada", "public", "The red notebook's index", "Indexes are a kindness. They are also a confession.", "notes,print"],
  ["ada", "public", "Soil, type, and patience", "Why the second draft should sit through a weekend.", "garden,print"],
  ["leo", "public", "A short repair log", "The hinge, the cable, and the sentence that was doing too much.", "tools,repair"],
  ["leo", "public", "Tools that stay out of the way", "A workbench is finished when you stop noticing it.", "tools,notes"],
  ["leo", "public", "The keyboard on the ferry", "Typing while the floor moves. A small study in friction.", "travel,tools"],
  ["sena", "public", "Dispatch from the reading room", "The lamp is borrowed. The hour is not.", "reading,letters"],
  ["sena", "public", "Voices at the edge of the hall", "How a quiet room still has a chorus.", "reading,notes"],
  ["sena", "public", "A borrowed lamp", "Return what you borrowed, including the metaphor.", "reading,night"],
  ["rowan", "public", "Weather for the walk home", "A forecast you can use without an app.", "weather,notes"],
  ["rowan", "public", "Maps that admit they are wrong", "The honest legend is a paragraph, not a scale bar.", "maps,notes"],
  ["rowan", "public", "Salt on the lens", "Looking at the water until the picture gives up.", "harbor,weather"],
  ["priya", "public", "The other shelf", "Books that do not match the room, and why they stay.", "reading,notes"],
  ["priya", "public", "Notes toward a slower feed", "A case for fewer posts and longer ones.", "fediverse,notes"],
  ["priya", "public", "What we underline twice", "The mark you make when you know you will forget.", "reading,letters"],
  ["admin", "public", "House style, written down", "Titles, handles, and the one dash we agreed to use.", "print,notes"],
  ["admin", "public", "The open drawer", "Where the unfinished issue actually lives.", "notes,desk"],
  ["admin", "public", "Corrections for last month", "Three facts we printed too quickly.", "print,letters"],
  ["admin", "public", "A note on handles", "How to write a name so the fediverse can carry it.", "fediverse,notes"],
  ["mira", "short", "Glass at six", "The inlet was glass. I wrote the water down before the wind arrived.", "harbor"],
  ["jules", "short", "Ink still wet", "Do not stack the sheets. The picture is still moving.", "print"],
  ["nico", "short", "Platform three", "The train was late and the page was early. I kept both.", "night"],
  ["ada", "short", "Last tomato", "It split on the vine. We ate it over the sink anyway.", "garden"],
  ["leo", "short", "One green test", "The suite passed. I still do not trust the hinge.", "tools"],
  ["mira", "draft", "Unsent: the winter route", "A letter about the path that closes when the ferry does.", "harbor,letters"],
  ["mira", "draft", "Half a review of the harbor charts", "The soundings are old. The rocks are not.", "harbor,maps"],
  ["mira", "draft", "Notes from the stairwell", "What I overheard, and what I will not print.", "notes"],
  ["admin", "draft", "Style sheet, unfinished", "Still arguing about the oxford comma and the kicker.", "print,desk"],
  ["admin", "draft", "The issue that slipped", "A table of contents with one hole in it.", "print"],
  ["admin", "draft", "Captions without pictures", "The photographs are late. The sentences are early.", "notes"],
  ["admin", "draft", "A private index", "Names I do not want on the public page yet.", "desk"],
  ["mira", "scheduled", "Friday's letter", "The weekly note, queued for when the week has actually started.", "letters"],
  ["mira", "scheduled", "The next colophon", "Credits for an issue that is still in the drawer.", "print"],
  ["admin", "scheduled", "Monday corrections", "The three lines we will fix when the week opens.", "print,desk"],
  ["admin", "scheduled", "Press schedule", "Who is on the desk, and who is on the water.", "desk"],
  ["admin", "scheduled", "A queued dispatch", "Held until the reading room has the lamp back.", "letters"],
  ["mira", "unlisted", "The list I did not post", "A working list. Useful, and not for the front page.", "notes"],
  ["nico", "unlisted", "Platform notes, unlisted", "Times and gates. Dull on purpose.", "travel"],
  ["mira", "private", "A line I am not publishing", "Kept here so I do not lose it, and so the feed does not get it.", "letters"],
  ["admin", "private", "Keys and drawers", "Where the spare key is. Not a metaphor.", "desk"],
];

const PARAS = [
  "The useful detail is rarely the one you planned to notice. It is the crate with no label, the sheet that dried crooked, the reader who arrived from a server you have never heard of.",
  "A small press has one advantage over a large one: it can stop. Stopping is not a failure of nerve. It is how the sentence finds its length.",
  "I keep a pencil in the same pocket as the house key. One of them opens a door. The other keeps me from pretending I will remember.",
  "On the fediverse a post is a letter that admits it might be forwarded. Write the letter anyway. Address it to one person, then let the protocol do the rest.",
  "Maps are arguments about what counts as a place. If the legend is longer than the coastline, you have started telling the truth.",
  "Night work has a sound. The lamp ticks. Somewhere a server answers a request you did not make. You keep the paragraph and ignore the fan.",
  "Gardens and drafts share a rule. You do not harvest on the day you plant, and you do not publish the sentence that only explains why you are publishing.",
  "Tools should leave the room quieter than they found it. If a screen needs a tour, it is not ready for the desk.",
  "An index is a map of your own impatience. The entries you skip are the ones a stranger will need. Put them in.",
  "Weather is the original CMS. It publishes on time, it does not take comments, and it corrects itself without a changelog.",
  "The reading room works because nobody owns the lamp for long. You finish the page, you pass the light, you do not sign the margin.",
  "Corrections are part of the issue, not a stain on it. Print the date. Print the fix. Leave the old line where a careful reader can find it.",
];

const REMOTE = [
  ["garden", "social.example"],
  ["typesetter", "press.example"],
  ["harborlight", "water.example"],
  ["folio", "books.example"],
  ["nightshift", "rail.example"],
  ["inkwell", "print.example"],
  ["marigold", "garden.example"],
  ["keel", "boats.example"],
  ["margin", "notes.example"],
  ["lamp", "rooms.example"],
  ["compass", "maps.example"],
  ["signal", "wire.example"],
] as const;

function actorUrl(name: string, host: string) {
  return `https://${host}/users/${name}`;
}

function coverSvg(person: (typeof PEOPLE)[number]) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 420" width="1600" height="420">
  <rect width="1600" height="420" fill="${person.ink}"/>
  <circle cx="960" cy="198" r="104" fill="${person.mark}" opacity="0.92"/>
  <text x="468" y="248" fill="${person.paper}" font-family="Georgia, 'Times New Roman', serif" font-size="176">${person.initials.slice(0, 1)}</text>
  <rect x="468" y="292" width="340" height="10" fill="${person.paper}"/>
  <rect x="468" y="314" width="190" height="6" fill="${person.paper}" opacity="0.72"/>
</svg>`;
}

function avatarSvg(person: (typeof PEOPLE)[number]) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
  <rect width="160" height="160" fill="${person.ink}"/>
  <circle cx="124" cy="36" r="28" fill="${person.mark}"/>
  <text x="80" y="98" text-anchor="middle" fill="${person.paper}" font-family="Georgia, 'Times New Roman', serif" font-size="54">${person.initials}</text>
</svg>`;
}

function essayBody(title: string, summary: string, index: number) {
  const a = PARAS[index % PARAS.length];
  const b = PARAS[(index * 3 + 1) % PARAS.length];
  const c = PARAS[(index * 5 + 4) % PARAS.length];
  if (title === "The long way around the inlet") {
    return [
      summary,
      "## The crate with no label",
      a,
      "## Stopping is part of the sentence",
      b,
      "## The legend and the coastline",
      c,
    ].join("\n\n");
  }
  return [summary, a, b, c].join("\n\n");
}

function toDoc(markdown: string) {
  const content = markdown
    .split(/\n\n+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((text) => {
      if (text.startsWith("## ")) {
        return {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: text.slice(3) }],
        };
      }
      return { type: "paragraph", content: [{ type: "text", text }] };
    });
  return { type: "doc", content };
}

function writeArt() {
  const root = join(import.meta.dir, "../../../apps/web/public/seed");
  mkdirSync(join(root, "banners"), { recursive: true });
  mkdirSync(join(root, "avatars"), { recursive: true });
  for (const person of PEOPLE) {
    writeFileSync(join(root, "banners", `${person.username}.svg`), coverSvg(person));
    writeFileSync(join(root, "avatars", `${person.username}.svg`), avatarSvg(person));
  }
}

async function main() {
  const force = process.argv.includes("--force");
  const env = getEnv();
  const domain = env.INSTANCE_DOMAIN;
  const db = getDb();

  const existing = await db
    .selectFrom("users")
    .select("username")
    .where("username", "=", "mira")
    .executeTakeFirst();

  if (existing && !force) {
    console.log("Demo data already present (mira). Re-run with --force to replace it.");
    process.exit(0);
  }

  writeArt();
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  if (existing && force) {
    await db.updateTable("instance_settings").set({ primary_user_id: null }).where("id", "=", 1).execute();
    await db.deleteFrom("page_views").execute();
    await db.deleteFrom("deliveries").execute();
    await db.deleteFrom("inbox_objects").execute();
    await db.deleteFrom("federation_domain_blocks").execute();
    await db.deleteFrom("users").where("username", "in", [...USERNAMES]).execute();
    console.log("Removed previous demo users");
  }

  const ids = new Map<string, string>();
  for (const person of PEOPLE) {
    const userId = randomUUID();
    ids.set(person.username, userId);
    await db
      .insertInto("users")
      .values({
        id: userId,
        username: person.username,
        email: `${person.username}@localhost`,
        password_hash: passwordHash,
        role: person.role,
        is_active: true,
        email_verified: true,
      })
      .execute();

    await db
      .insertInto("user_profiles")
      .values({
        user_id: userId,
        full_name: person.fullName,
        bio: person.bio,
        social_github: person.github ?? null,
        social_website: person.website ?? null,
        social_x: person.x ?? null,
        social_youtube: person.youtube ?? null,
        social_reddit: person.reddit ?? null,
        social_linkedin: person.linkedin ?? null,
        support_url: person.support ?? null,
        support_text: person.support ? "Support the press" : null,
        avatar_url: `/seed/avatars/${person.username}.svg`,
        banner_url: `/seed/banners/${person.username}.svg`,
      })
      .execute();

    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    await db
      .insertInto("user_keys")
      .values({
        user_id: userId,
        public_key_pem: publicKey,
        private_key_pem: privateKey,
        key_id: `https://${domain}/ap/users/${person.username}#main-key`,
      })
      .execute();

    await db
      .insertInto("media")
      .values([
        {
          filename: `banner-${person.username}.svg`,
          url: `/seed/banners/${person.username}.svg`,
          user_id: userId,
          asset_type: "banner",
          post_id: null,
          size: 900,
          mime_type: "image/svg+xml",
        },
        {
          filename: `avatar-${person.username}.svg`,
          url: `/seed/avatars/${person.username}.svg`,
          user_id: userId,
          asset_type: "post_attachment",
          post_id: null,
          size: 420,
          mime_type: "image/svg+xml",
        },
      ])
      .execute();
  }

  const miraId = ids.get("mira")!;
  const settingsRow = await db
    .selectFrom("instance_settings")
    .select("id")
    .where("id", "=", 1)
    .executeTakeFirst();

  const settingsValues = {
    instance_name: "Northwind",
    instance_description:
      "Field notes from a small press on the fediverse. Essays, letters, and the odd dispatch.",
    instance_domain: domain,
    open_registrations: false,
    admin_email: "admin@localhost",
    smtp_url: null,
    federation_enabled: true,
    following_enabled: true,
    use_profile_as_landing: false,
    primary_user_id: miraId,
    theme_id: "aurora" as const,
    ai_base_url: null,
    ai_api_key: null,
    ai_model: null,
    ai_max_tokens: null,
    ai_temperature: null,
  };

  if (settingsRow) {
    await db.updateTable("instance_settings").set(settingsValues).where("id", "=", 1).execute();
  } else {
    await db.insertInto("instance_settings").values({ id: 1, ...settingsValues }).execute();
  }

  const enabledFlags = [
    "code_snippets",
    "link_archive",
    "custom_post_meta",
    "bookmarks",
    "reposts",
    "threads",
    "short_posts",
    "scheduled_posts",
    "trending",
    "analytics",
    "custom_themes",
  ];
  await db.updateTable("feature_flags").set({ enabled: true }).where("key", "in", enabledFlags).execute();

  type MadePost = {
    id: string;
    author: string;
    title: string;
    kind: Kind;
    published: boolean;
  };
  const made: MadePost[] = [];
  let publicSlot = 0;
  const threadMembers: string[] = [];

  for (let index = 0; index < PIECES.length; index++) {
    const [author, kind, title, summary, tagLine] = PIECES[index];
    const authorId = ids.get(author);
    if (!authorId) throw new Error(`Unknown author ${author}`);
    const tags = tagLine.split(",").map((tag) => tag.trim()).filter(Boolean);
    const markdown = essayBody(title, summary, index);
    const postId = generateId();
    let publishedAt: Date | null = null;
    let scheduledAt: Date | null = null;
    let visibility: "public" | "unlisted" | "private" = "public";

    if (kind === "draft") {
      visibility = "private";
    } else if (kind === "scheduled") {
      visibility = "private";
      scheduledAt = new Date(Date.now() + (2 + (index % 5)) * 24 * 60 * 60 * 1000);
    } else if (kind === "unlisted") {
      visibility = "unlisted";
      publishedAt = new Date(Date.now() - (10 + index) * 60 * 60 * 1000);
    } else if (kind === "private") {
      visibility = "private";
      publishedAt = new Date(Date.now() - (12 + index) * 60 * 60 * 1000);
    } else {
      const hours = publicSlot === 0 ? 1 : publicSlot * 18;
      publishedAt = new Date(Date.now() - hours * 60 * 60 * 1000);
      publicSlot += 1;
    }

    await db
      .insertInto("posts")
      .values({
        id: postId,
        author_id: authorId,
        title,
        banner_url: kind === "short" ? null : `/seed/banners/${author}.svg`,
        content_markdown: markdown,
        content_blocks_json: toDoc(markdown) as never,
        summary,
        hashtags: tags,
        like_count: 0,
        view_count: 12 + (index % 9) * 17,
        published_at: publishedAt,
        scheduled_at: scheduledAt,
        visibility,
        ap_object_id: `https://${domain}/post/${postId}`,
        repost_of_id: null,
        post_type: kind === "short" ? "short" : "article",
        thread_id: null,
        thread_position: null,
        current_version: 1,
      })
      .execute();

    await db
      .insertInto("post_versions")
      .values({
        id: randomUUID(),
        post_id: postId,
        version: 1,
        title,
        content_markdown: markdown,
        content_blocks_json: toDoc(markdown) as never,
        summary,
        banner_url: kind === "short" ? null : `/seed/banners/${author}.svg`,
        hashtags: tags,
        changelog: "Initial version",
        created_by: authorId,
      })
      .execute();

    if (tags.length > 0) {
      await db
        .insertInto("post_hashtags")
        .values(tags.map((tag) => ({ post_id: postId, tag })))
        .execute();
    }

    if (author === "jules" && kind === "public" && threadMembers.length < 3) {
      threadMembers.push(postId);
    }

    made.push({
      id: postId,
      author,
      title,
      kind,
      published: publishedAt !== null && visibility === "public",
    });
  }

  const threadId = generateId();
  await db
    .insertInto("threads")
    .values({
      id: threadId,
      user_id: ids.get("jules")!,
      title: "Three rooms, one window",
    })
    .execute();
  for (let position = 0; position < threadMembers.length; position++) {
    await db
      .updateTable("posts")
      .set({ thread_id: threadId, thread_position: position + 1 })
      .where("id", "=", threadMembers[position])
      .execute();
  }

  const source = made.find((post) => post.title === "Margin notes for a small press");
  if (source) {
    const repostId = generateId();
    const repostTitle = "Repost: Margin notes for a small press";
    const repostBody = essayBody(
      repostTitle,
      "Leo passed Mira's note along, with one line of his own in the margin.",
      3
    );
    await db
      .insertInto("posts")
      .values({
        id: repostId,
        author_id: ids.get("leo")!,
        title: repostTitle,
        banner_url: "/seed/banners/leo.svg",
        content_markdown: repostBody,
        content_blocks_json: toDoc(repostBody) as never,
        summary: "Leo passed Mira's note along, with one line of his own in the margin.",
        hashtags: ["print", "notes"],
        like_count: 0,
        view_count: 40,
        published_at: new Date(Date.now() - 5 * 60 * 60 * 1000),
        scheduled_at: null,
        visibility: "public",
        ap_object_id: `https://${domain}/post/${repostId}`,
        repost_of_id: source.id,
        post_type: "article",
        thread_id: null,
        thread_position: null,
        current_version: 1,
      })
      .execute();
    made.push({
      id: repostId,
      author: "leo",
      title: repostTitle,
      kind: "public",
      published: true,
    });
  }

  const publicPosts = made.filter((post) => post.published);
  const likers = PEOPLE.filter((person) => person.role !== "reader").map((person) => person.username);
  let likeCount = 0;
  for (let index = 0; index < publicPosts.length; index++) {
    const post = publicPosts[index];
    const fans = [0, 1, 2].map((offset) => likers[(index + offset) % likers.length]).filter((name) => name !== post.author);
    for (const name of fans) {
      await db
        .insertInto("post_likes")
        .values({
          post_id: post.id,
          user_id: ids.get(name)!,
          actor: `https://${domain}/ap/users/${name}`,
          activity_id: `https://${domain}/ap/activities/${randomUUID()}`,
        })
        .execute();
      likeCount += 1;
    }
    await db
      .updateTable("posts")
      .set({ like_count: fans.length })
      .where("id", "=", post.id)
      .execute();
  }

  const bookmarkOwners = ["mira", "admin", "quinn"];
  for (const owner of bookmarkOwners) {
    for (const post of publicPosts.slice(0, 8)) {
      await db
        .insertInto("bookmarks")
        .values({
          user_id: ids.get(owner)!,
          post_id: post.id,
          url: null,
          post_title: post.title,
        })
        .execute();
    }
    await db
      .insertInto("bookmarks")
      .values({
        user_id: ids.get(owner)!,
        post_id: null,
        url: "https://www.w3.org/TR/activitypub/",
        post_title: "ActivityPub",
      })
      .execute();
  }

  const notifyFor = ["mira", "admin", "jules", "nico"];
  for (const username of notifyFor) {
    const userId = ids.get(username)!;
    const sample = publicPosts.find((post) => post.author === username) ?? publicPosts[0];
    const notes: Array<{ type: "follow" | "like"; label: string; post: string | null; read: boolean }> = [
      { type: "follow", label: "@garden@social.example", post: null, read: false },
      { type: "follow", label: "@typesetter@press.example", post: null, read: false },
      { type: "like", label: "@folio@books.example", post: sample.id, read: false },
      { type: "like", label: "@keel@boats.example", post: sample.id, read: true },
      { type: "follow", label: "@lamp@rooms.example", post: null, read: true },
    ];
    for (const note of notes) {
      await db
        .insertInto("notifications")
        .values({
          id: randomUUID(),
          user_id: userId,
          type: note.type,
          actor_label: note.label,
          actor_url: null,
          post_id: note.post,
          body: note.type === "like" ? `liked “${sample.title}”` : "followed you",
          read_at: note.read ? new Date(Date.now() - 2 * 60 * 60 * 1000) : null,
        })
        .execute();
    }
  }

  const snippetSeeds = [
    ["mira", "Colophon footer", "css", "The rule under the last page.", ".colophon { border-top: 1px solid currentColor; padding-top: 1rem; }"],
    ["leo", "Retry with a ceiling", "ts", "Stop retrying after the fifth attempt.", "export function shouldRetry(attempt: number) {\n  return attempt < 5;\n}"],
    ["nico", "Night query", "sql", "Posts from the last week, newest first.", "select title, published_at\nfrom posts\nwhere published_at > now() - interval '7 days'\norder by published_at desc;"],
    ["jules", "Thread join", "sql", "A thread and its positions.", "select thread_position, title\nfrom posts\nwhere thread_id is not null\norder by thread_position;"],
    ["ada", "Garden checklist", "md", "What to write down before the frost.", "Last fruit\nSeed saved\nBed covered"],
    ["priya", "Shelf sort", "ts", "Sort a shelf by the underline, not the spine.", "export function byMarks(a: { marks: number }, b: { marks: number }) {\n  return b.marks - a.marks;\n}"],
    ["rowan", "Wind note", "txt", "A one-line forecast.", "West, then quiet after four."],
    ["sena", "Lamp hours", "json", "Who has the lamp this week.", "{ \"mon\": \"sena\", \"tue\": \"mira\", \"wed\": \"ada\" }"],
    ["admin", "House dashes", "md", "Private style note.", "Use the em dash. Do not stack two hyphens."],
    ["leo", "Fork of the retry", "ts", "A tighter ceiling for the ferry keyboard.", "export function shouldRetry(attempt: number) {\n  return attempt < 3;\n}"],
  ] as const;

  let parentSnippet: string | null = null;
  for (let index = 0; index < snippetSeeds.length; index++) {
    const [author, title, language, description, code] = snippetSeeds[index];
    const id = generateId();
    const visibility = author === "admin" ? "private" : index === 4 ? "followers" : "public";
    await db
      .insertInto("snippets")
      .values({
        id,
        title,
        description,
        user_id: ids.get(author)!,
        language,
        code,
        visibility,
        current_version: 1,
        fork_of: index === snippetSeeds.length - 1 ? parentSnippet : null,
        tags: [language, "northwind"],
        view_count: 10 + index * 3,
      })
      .execute();
    await db
      .insertInto("snippet_versions")
      .values({
        id: randomUUID(),
        snippet_id: id,
        version: 1,
        code,
        changelog: "Initial version",
      })
      .execute();
    if (title === "Retry with a ceiling") parentSnippet = id;
  }

  const linkSeeds = [
    ["mira", "ActivityPub", "https://www.w3.org/TR/activitypub/", "The protocol the press ships on.", "spec,fediverse"],
    ["mira", "Activity Streams", "https://www.w3.org/TR/activitystreams-core/", "The vocabulary behind the letters.", "spec"],
    ["nico", "MDN CSS", "https://developer.mozilla.org/en-US/docs/Web/CSS", "When the stylesheet needs a second opinion.", "tools"],
    ["leo", "SQLite quirks", "https://www.sqlite.org/quirks.html", "A repair manual for quiet databases.", "tools"],
    ["ada", "Seed saving", "https://example.org/northwind/seeds", "Notes from the garden, kept off the big web.", "garden"],
    ["jules", "A room with one window", "https://example.org/northwind/rooms", "The essay's floor plan.", "threads"],
    ["sena", "Reading room hours", "https://example.org/northwind/hours", "When the lamp is lit.", "reading"],
    ["rowan", "A wrong map", "https://example.org/northwind/maps", "The coastline we keep correcting.", "maps"],
    ["priya", "The other shelf", "https://example.org/northwind/shelf", "A list of books that do not match.", "reading"],
    ["admin", "House style", "https://example.org/northwind/style", "Dashes, kickers, and handles.", "print"],
    ["mira", "Colophon", "https://example.org/northwind/colophon", "Who set the type this month.", "print"],
    ["quinn", "A reader's pile", "https://example.org/northwind/pile", "What Quinn has not finished.", "notes"],
  ] as const;

  for (const [author, title, url, description, tagLine] of linkSeeds) {
    const id = generateId();
    await db
      .insertInto("links")
      .values({
        id,
        url,
        title,
        description,
        thumbnail: `/seed/banners/${author}.svg`,
        og_image: `/seed/banners/${author}.svg`,
        user_id: ids.get(author)!,
        tags: tagLine.split(","),
        view_count: 6,
        is_public: author !== "quinn",
      })
      .execute();
    await db
      .insertInto("link_snapshots")
      .values({
        id: randomUUID(),
        link_id: id,
        archived_url: url,
      })
      .execute();
  }

  const featured = made.find((post) => post.title === "The long way around the inlet")!;
  await db
    .insertInto("post_meta")
    .values([
      { id: randomUUID(), post_id: featured.id, key: "series", value: "Harbor letters" },
      { id: randomUUID(), post_id: featured.id, key: "deck", value: "Issue 12" },
      {
        id: randomUUID(),
        post_id: source?.id ?? featured.id,
        key: "series",
        value: "Press notes",
      },
    ])
    .execute();

  const viewRows: Array<{
    path: string;
    post_id: string | null;
    author_id: string | null;
    referrer: string | null;
    referrer_host: string | null;
    user_agent: string;
    ip_hash: string;
    session_id: string;
    created_at: Date;
  }> = [];
  const hosts = ["social.example", "press.example", "news.example", "github.com", "en.wikipedia.org"];
  for (let day = 0; day < 28; day++) {
    const count = 6 + ((day * 3) % 11);
    for (let n = 0; n < count; n++) {
      const post = publicPosts[(day + n) % publicPosts.length];
      const host = n % 5 === 0 ? null : hosts[(day + n) % hosts.length];
      const when = new Date(Date.now() - day * 24 * 60 * 60 * 1000 - n * 60 * 60 * 1000);
      viewRows.push({
        path: n % 4 === 0 ? "/" : `/post/${post.id}`,
        post_id: n % 4 === 0 ? null : post.id,
        author_id: n % 4 === 0 ? null : ids.get(post.author)!,
        referrer: host ? `https://${host}/share/${day}` : null,
        referrer_host: host,
        user_agent: "NorthwindSeed/1.0",
        ip_hash: createHash("sha256").update(`seed-view-${day}-${n}`).digest("hex"),
        session_id: `seed-${day}-${n % 4}`,
        created_at: when,
      });
    }
  }
  for (let offset = 0; offset < viewRows.length; offset += 80) {
    await db.insertInto("page_views").values(viewRows.slice(offset, offset + 80)).execute();
  }

  for (const person of PEOPLE) {
    if (person.role === "reader") continue;
    for (let index = 0; index < 6; index++) {
      const [name, host] = REMOTE[(PEOPLE.indexOf(person) + index) % REMOTE.length];
      const remote = actorUrl(name, host);
      await db
        .insertInto("followers")
        .values({
          local_user_id: ids.get(person.username)!,
          remote_actor: remote,
          inbox_url: `${remote}/inbox`,
          remote_username: name,
          remote_domain: host,
          approved: index % 4 !== 0,
        })
        .onConflict((oc) => oc.columns(["local_user_id", "remote_actor"]).doNothing())
        .execute();
    }
  }

  const followed = REMOTE.slice(0, 8);
  for (let index = 0; index < followed.length; index++) {
    const [name, host] = followed[index];
    const remote = actorUrl(name, host);
    await db
      .insertInto("following")
      .values({
        local_user_id: miraId,
        remote_actor: remote,
        inbox_url: `${remote}/inbox`,
        activity_id: `https://${domain}/ap/activities/${randomUUID()}`,
        accepted: index < 5,
      })
      .execute();

    const objectId = `${remote}/posts/${index + 1}`;
    const noteTitle = [
      "Tide table",
      "A sheet still drying",
      "Platform lamps",
      "The extra shelf",
      "Wind after four",
      "Colophon scraps",
      "Seed envelopes",
      "A wrong coastline",
    ][index];
    await db
      .insertInto("inbox_objects")
      .values({
        id: randomUUID(),
        type: index === 7 ? "Announce" : "Create",
        actor: remote,
        object_id: objectId,
        local_user_id: miraId,
        raw: {
          "@context": "https://www.w3.org/ns/activitystreams",
          type: index === 7 ? "Announce" : "Create",
          actor: remote,
          published: new Date(Date.now() - index * 8 * 60 * 60 * 1000).toISOString(),
          object: {
            id: objectId,
            type: "Note",
            name: noteTitle,
            summary: `${name} sent a note across to Northwind.`,
            content: `${noteTitle}. The water was louder than the room, so I kept the sentence short.`,
            url: objectId,
            published: new Date(Date.now() - index * 8 * 60 * 60 * 1000).toISOString(),
          },
        } as never,
      })
      .execute();
  }

  const deliveryStatuses = ["sent", "sent", "sent", "sent", "failed", "failed", "failed", "retrying", "retrying", "pending", "pending", "sent"] as const;
  for (let index = 0; index < deliveryStatuses.length; index++) {
    const status = deliveryStatuses[index];
    const [name, host] = REMOTE[index % REMOTE.length];
    await db
      .insertInto("deliveries")
      .values({
        id: randomUUID(),
        activity_id: `https://${domain}/ap/activities/${randomUUID()}`,
        remote_inbox: `https://${host}/users/${name}/inbox`,
        status,
        attempt_count: status === "sent" ? 1 : status === "pending" ? 0 : 3 + (index % 3),
        last_error: status === "failed" ? "Remote inbox timed out" : status === "retrying" ? "HTTP 502 from remote" : null,
        user_id: miraId,
        post_id: featured.id,
        activity_json: { type: "Create", actor: `https://${domain}/ap/users/mira` } as never,
      })
      .execute();
  }

  await db
    .insertInto("federation_domain_blocks")
    .values([
      {
        id: randomUUID(),
        domain: "spam.example",
        reason: "Unsolicited follow spam",
        created_by: miraId,
      },
      {
        id: randomUUID(),
        domain: "scrapers.example",
        reason: "Bulk fetches with no identify",
        created_by: ids.get("admin")!,
      },
    ])
    .execute();

  const now = Date.now();
  await db
    .insertInto("user_invites")
    .values([
      {
        id: randomUUID(),
        token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
        email: "guest.writer@example.org",
        role: "author",
        invited_by: miraId,
        expires_at: new Date(now + 7 * 24 * 60 * 60 * 1000),
      },
      {
        id: randomUUID(),
        token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
        email: "reader.plus@example.org",
        role: "reader",
        invited_by: ids.get("admin")!,
        expires_at: new Date(now + 3 * 24 * 60 * 60 * 1000),
        accepted_at: new Date(now - 2 * 24 * 60 * 60 * 1000),
        accepted_user_id: ids.get("quinn")!,
      },
      {
        id: randomUUID(),
        token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
        email: "old.invite@example.org",
        role: "author",
        invited_by: miraId,
        expires_at: new Date(now - 1 * 24 * 60 * 60 * 1000),
        revoked_at: new Date(now - 12 * 60 * 60 * 1000),
      },
    ])
    .execute();

  await db
    .insertInto("oidc_accounts")
    .values({
      user_id: miraId,
      provider: "https://id.example",
      provider_account_id: randomUUID(),
      email: "mira@localhost",
      email_verified: true,
      name: "Mira Chen",
      picture: "/seed/avatars/mira.svg",
    })
    .execute();

  for (const username of ["mira", "admin"]) {
    const secret = randomUUID();
    await db
      .insertInto("mcp_api_keys")
      .values({
        id: randomUUID(),
        user_id: ids.get(username)!,
        name: username === "mira" ? "Desk client" : "Backup client",
        key_prefix: `xlog_${username.slice(0, 4)}_${secret.slice(0, 4)}`,
        key_hash: createHash("sha256").update(secret).digest("hex"),
        scopes: "read_write",
        last_used_at: username === "mira" ? new Date(now - 5 * 60 * 60 * 1000) : null,
      })
      .execute();
  }

  const counts = {
    users: PEOPLE.length,
    posts: made.length,
    publicPosts: made.filter((post) => post.kind === "public" || post.kind === "short").length,
    drafts: made.filter((post) => post.kind === "draft").length,
    scheduled: made.filter((post) => post.kind === "scheduled").length,
    likes: likeCount,
    views: viewRows.length,
  };

  console.log("Seeded Northwind");
  console.log(
    `  ${counts.users} users, ${counts.posts} posts (${counts.publicPosts} public or short, ${counts.drafts} drafts, ${counts.scheduled} scheduled)`
  );
  console.log(`  ${counts.likes} likes, ${counts.views} page views, plus follows, links, snippets, bookmarks`);
  console.log("Sign in at http://localhost:4000/login");
  console.log("  mira or admin");
  console.log(`  password ${PASSWORD} (same for every seeded account)`);
  console.log("Profile: http://localhost:4000/u/mira");
  process.exit(0);
}

main().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
