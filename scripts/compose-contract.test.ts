import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

const root = join(import.meta.dir, "..");

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

function between(text: string, start: string, end: string): string {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`missing section ${start}`);
  return text.slice(from, to);
}

describe("compose contract", () => {
  const prod = read("infra/compose/docker-compose.yml");
  const dev = read("infra/compose/docker-compose.dev.yml");

  test("neither compose file hardcodes the old database password", () => {
    expect(prod).not.toContain("xlogpass");
    expect(dev).not.toContain("xlogpass");
    expect(read(".env.example")).not.toContain("xlogpass");
    expect(read("spec.md")).not.toContain("xlogpass");
  });

  test("production compose does not publish Postgres or Redis", () => {
    expect(prod).not.toMatch(/"\d[\d.]*:\d+:5432"/);
    expect(prod).not.toMatch(/"\d[\d.]*:\d+:6379"/);
    expect(prod).not.toMatch(/- "5432:5432"/);
    expect(prod).not.toMatch(/- "6379:6379"/);
    expect(prod).toContain("internal: true");
    expect(prod).toContain("127.0.0.1:3000:3000");
    expect(prod).toContain("127.0.0.1:8080:8080");
  });

  test("production app services drop capabilities and mount a read-only root", () => {
    expect(prod).toContain("cap_drop: [ALL]");
    expect(prod).toContain("no-new-privileges:true");
    expect(prod).toContain("read_only: true");
    expect(prod).toContain("restart: unless-stopped");
  });

  test("the web service does not receive database, session, or object-store secrets", () => {
    const web = between(prod, "\n  web:\n", "\nnetworks:\n");
    for (const key of [
      "DATABASE_URL",
      "REDIS_URL",
      "SESSION_SECRET",
      "DATA_ENCRYPTION_KEY",
      "OIDC_CLIENT_SECRET",
      "SMTP_URL",
      "MEDIA_S3_",
      "MCP_API_KEY",
      "env_file",
    ]) {
      expect(web).not.toContain(key);
    }
    expect(web).toContain("BACKEND_API_URL: http://api:8080");
  });

  test("dev compose publishes only on loopback and does not give the web service the env file", () => {
    expect(dev).not.toMatch(/- "\d+:\d+"/);
    expect(dev).toContain("127.0.0.1:5432:5432");
    expect(dev).toContain("127.0.0.1:6379:6379");
    expect(dev).toContain("127.0.0.1:8080:8080");
    expect(dev).toContain("127.0.0.1:3000:3000");
    const web = between(dev, "\n  web:\n", "\n  worker:\n");
    expect(web).not.toContain("env_file");
    expect(web).not.toContain("DATABASE_URL");
    expect(web).not.toContain("SESSION_SECRET");
    expect(web).not.toContain("xlogpass");
  });

  test("images are pinned by digest and .dockerignore keeps the dev .next directory out of the context", () => {
    const ignore = read(".dockerignore");
    expect(ignore).toMatch(/^\*\*\/\.next$/m);
    expect(ignore).toMatch(/^\*\*\/node_modules$/m);
    expect(ignore).toMatch(/^\*\*\/\.env$/m);
    expect(ignore).toMatch(/^\*\*\/\.env\.\*$/m);
    for (const file of [
      "Dockerfile",
      "infra/docker/api.Dockerfile",
      "infra/docker/worker.Dockerfile",
      "infra/docker/web.Dockerfile",
    ]) {
      const text = read(file);
      expect(text).toContain("@sha256:");
      expect(text).toMatch(/^USER /m);
      expect(text).toContain("HEALTHCHECK");
    }
  });
});
