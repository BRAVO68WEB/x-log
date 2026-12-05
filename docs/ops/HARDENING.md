# Container hardening

Files only. Nothing in this change was deployed, no image was pushed, and no production secret was rotated.

Secret rotation has to happen first. It needs the production credentials, which are held for Jyotirmoy. Shipping a new image without rotation leaves any secret that was in the old container valid.

## Rotate these before the new containers run

Do this in the production environment, not from this repo.

| Secret | Why |
| --- | --- |
| `SESSION_SECRET` | Signs session cookies. Rotation signs every current user out. |
| Database password | The old compose file shipped `xlogpass`. |
| Redis password | The old Redis had no password and was published on the host. |
| `OIDC_CLIENT_SECRET` | Web login client. |
| `SMTP_URL` | Mail password, if it was set. |
| `MEDIA_S3_ACCESS_KEY_ID` and `MEDIA_S3_SECRET_ACCESS_KEY` | Object storage. |
| `MCP_API_KEY` and per-user MCP keys | Bearer access to `/mcp`. |
| `POSTHOG_KEY` | Server project key, if it was set. |
| ActivityPub private keys and Nostr secrets | Assume a compromised container could read them. |

`DATA_ENCRYPTION_KEY` is not a drop-in rotation. It encrypts ActivityPub private keys and Nostr secrets at rest. Replacing it without re-encrypting those rows makes them unreadable. Plan that separately. Do not generate a new key and restart.

After rotation, record the image digest and Next version that were actually running. This repo cannot see that.

## What the files do

The root `Dockerfile` is still the combined image. `.github/workflows/docker-build-push.yml` builds that file and pushes to GHCR on `main` and `dev`. This branch was not pushed. A later merge will publish a new combined image. Do not point production at it until the rotation above is done.

Split images, for the rollout after rotation:

| File | Runtime | User | Check |
| --- | --- | --- | --- |
| `infra/docker/web.Dockerfile` | `gcr.io/distroless/nodejs22-debian12:nonroot` | `nonroot` (uid 65532) | `GET /login` on port 3000 |
| `infra/docker/api.Dockerfile` | `oven/bun:1.3.13-alpine` | `bun` (uid 1000) | `GET /health` on port 8080 |
| `infra/docker/worker.Dockerfile` | `oven/bun:1.3.13-alpine` | `bun` (uid 1000) | `GET /health` on 127.0.0.1:8081 |

The API keeps Bun because migrations are loaded from `packages/db/src/migrations` on disk. A compiled binary would drop those files.

The web dependencies are installed with Debian Bun, not Alpine. Next traces `sharp` for the libc it was installed on. An Alpine install would put the musl binary into a Debian runtime and image optimization would fail. The combined image stays on Alpine for both install and `next start`, so its libc matches.

`next build` and `next start` are run with Node 22, not Bun. Bun 1.3.13 crashes while loading Next's compiled server runtime (`Expected CommonJS module to have a function wrapper`). The split web image builds with Node and runs on distroless Node. The combined image copies the same Alpine Node binary into the runtime so `apps/web` `start` can call it. The API and the worker still run on Bun.

Digests were taken on 2026-12-05 with `docker buildx imagetools inspect` (index digests, so amd64 and arm64 both resolve):

| Tag | Digest |
| --- | --- |
| `oven/bun:1.3.13-alpine` | `sha256:4de475389889577f346c636f956b42a5c31501b654664e9ae5726f94d7bb5349` |
| `oven/bun:1.3.13` (Debian, web dependency install) | `sha256:87416c977a612a204eb54ab9f3927023c2a3c971f4f345a01da08ea6262ae30e` |
| `node:22-bookworm-slim` (web `next build` only) | `sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb` |
| `node:22-alpine` (combined-image `next build` only) | `sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694` |
| `postgres:16.16-alpine` | `sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d` |
| `redis:7.4.12-alpine` | `sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe` |
| `gcr.io/distroless/nodejs22-debian12:nonroot` | `sha256:13593b7570658e8477de39e2f4a1dd25db2f836d68a0ba771251572d23bb4f8e` |

Refresh with `docker buildx imagetools inspect <tag>` and replace the digest in the Dockerfile or compose file. The tag name is documentation. The digest is what Docker pulls.

## Per-service environment

Copy `infra/compose/.env.example` to `infra/compose/.env` (gitignored). Passwords are `openssl rand -hex 24` so they can be embedded in URLs. Do not use `@`, `:`, `/`, `#`, or `$`.

| Variable | web | api | worker |
| --- | --- | --- | --- |
| `BACKEND_API_URL` | yes (`http://api:8080`) | no | no |
| `NEXT_PUBLIC_LANDING_FIELD`, `NEXT_PUBLIC_POSTHOG_*` | build args only | no | no |
| `DATABASE_URL`, `REDIS_URL` | no | yes | yes |
| `SESSION_SECRET` | no | yes | yes, because `getEnv()` requires it |
| `DATA_ENCRYPTION_KEY` | no | yes | yes, same reason, and delivery signs stored keys |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`, `OIDC_DISCOVERY_URL` | no | yes | yes in production, same shared schema |
| `INSTANCE_DOMAIN`, `NEXT_PUBLIC_API_URL` | no | yes (`NEXT_PUBLIC_API_URL` is the public site origin, for CSRF) | `INSTANCE_DOMAIN` only |
| `SMTP_URL`, `MEDIA_S3_*`, `MCP_API_KEY`, `OPENAI_API_KEY` | no | optional file `infra/compose/env/api.env` | no |
| `POSTHOG_*` server, `OTEL_*` | no | optional `api.env` | optional `worker.env` |

`NEXT_PUBLIC_*` values are baked into the web image at build time. Changing the landing field or the public PostHog key means rebuilding the web image. `BACKEND_API_URL` is also read when the image is built, because the Next middleware inlines it. The runtime default is the same `http://api:8080`. A different internal API hostname needs a rebuild.

The worker does not send mail, talk to S3, or check MCP keys. It still receives `SESSION_SECRET`, `DATA_ENCRYPTION_KEY`, and the OIDC client values because `getEnv()` validates one schema and production refuses to boot without OIDC. Splitting that schema so the worker can start without `OIDC_CLIENT_SECRET` is not done.

Optional keys go in `infra/compose/env/api.env` and `infra/compose/env/worker.env`, copied from the `*.env.example` files beside them. Those copies are gitignored. Delete lines you are not setting. A blank `MCP_API_KEY=` or `MCP_OAUTH_ISSUER=` fails startup.

The web service has no `env_file`. It is on the `edge` network only. Postgres and Redis are on `data`, which is `internal: true`, so they have no route to the internet and the web container cannot open `db:5432`.

## Postgres, Redis, and the read-only root

Postgres and Redis are not published in `docker-compose.yml`. Web is `127.0.0.1:3000` and the API is `127.0.0.1:8080`, for a reverse proxy on the same machine. Widen those binds only if you mean the service to be reachable on that interface.

The official Postgres and Redis entrypoints start as root, chown the data volume, and drop privileges. They cannot run with `cap_drop: [ALL]` and nothing added back. The compose file drops all capabilities and adds `CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `SETUID`, and `SETGID`. `security_opt: [no-new-privileges:true]` is set. The root filesystem is read-only. Postgres gets tmpfs on `/tmp` and `/run/postgresql`. Redis gets tmpfs on `/tmp`. The data directories are volumes.

That flag set was started once in throwaway containers (not the local preview stack) on 2026-12-05. Postgres accepted connections. Redis ran as uid 999 and answered `PING`. An upload volume was chowned to uid 1000 by the one-shot `api-uploads-init` service, which has no network and exits.

`POSTGRES_USER=xlog` is still a superuser. The API migrates on boot (`apps/api/src/index.ts`), so the long-lived role needs to own the schema. A separate `xlog_app` role with a one-shot migrate task is deferred until that boot migration is split out.

Redis `--requirepass` is in the container argv. `docker inspect` shows it. Prefer a hex password. The healthcheck reads `REDIS_PASSWORD` inside the container and does not put a second copy in the check command.

Local media is the volume `api_uploads` mounted at `/app/apps/api/uploads`. Production should set `MEDIA_DRIVER=s3` in the API environment and put the keys only in `api.env`.

## Rollout after rotation

1. Confirm the rotation list above, including the encryption-key plan.
2. On a non-production host, from the repo root:

```bash
cp infra/compose/.env.example infra/compose/.env
# fill the required values. Do not commit that file.
chmod 600 infra/compose/.env
docker compose -f infra/compose/docker-compose.yml --env-file infra/compose/.env build
docker compose -f infra/compose/docker-compose.yml --env-file infra/compose/.env up -d
```

3. The API applies migrations on startup. Watch `docker compose logs api` until `/health` is ok, then the worker, then the web container.
4. Put TLS in front of `127.0.0.1:3000`. Leave 5432 and 6379 unpublished.
5. The combined image remains the rollback:

```bash
docker build -t xlog .
```

`CMD` is still `bun run start` (API on 8080, Next on 3000, worker in the same container) and the user is `bun`. Do not set `PORT` on this container. The API and `next start` both read it, so one value binds both to the same port. Leave it unset and the API stays on 8080 while Next stays on 3000. That process still needs every secret. `turbo run start` and `turbo run dev` use `envMode: loose` so Turbo does not strip runtime variables that are not listed in `turbo.json`. Use the combined image only to get back to a known boot, then return to the split file. Retire the combined image once the split stack is healthy.

6. The GHCR workflow was not changed to push `xlog-api`, `xlog-web`, or `xlog-worker`. Those tags (`xlog-*:local`) are local. Adding them to the push workflow is a later step, after rotation.

## Dev compose

`infra/compose/docker-compose.dev.yml` binds every published port to `127.0.0.1` and reads `POSTGRES_PASSWORD` and `REDIS_PASSWORD` from `infra/compose/.env`. There is no `xlogpass`.

Do not start that file while the shared Redis on `127.0.0.1:6379` is in use. This compose publishes that port. The preview stack for this branch uses that Redis (database 7) and a different Postgres (`127.0.0.1:55432`). It does not use this compose file.

The dev web service does not load `.env`. It is given the public URL and `BACKEND_API_URL=http://api:8080` only. Inside the container, Next listens on `0.0.0.0:3000` so the published port reaches it. The npm script `next dev --port 4000` is for `bun run dev` on the host, not for this compose service.

Dev Postgres and Redis use the same read-only root and capability set as production. The app services drop all capabilities and set `no-new-privileges`. They are not read-only: the source tree is bind-mounted.

## Local image build

`.dockerignore` excludes nested `**/.next`, `**/node_modules`, and `**/.env` files (an unqualified name matches only the context root). A `docker build` context does not include the directory `next dev` is writing, and the build writes its output inside the builder, not back to the host.

```bash
docker build -f infra/docker/api.Dockerfile -t xlog-api:local .
docker build -f infra/docker/worker.Dockerfile -t xlog-worker:local .
docker build -f infra/docker/web.Dockerfile -t xlog-web:local .
docker build -t xlog:local .
```

Do not run `next build` on the host while `next dev` is running.
