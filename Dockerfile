# syntax=docker/dockerfile:1
# Combined api + web + worker image. GitHub Actions still builds this file
# (see .github/workflows/docker-build-push.yml). Prefer the split images in
# infra/docker/ for a new deploy. Rollout order is docs/ops/HARDENING.md.
#
# Digest pinned 2026-12-05 from `docker buildx imagetools inspect oven/bun:1.3.13-alpine`.
# Alpine matches the sharp build that `next start` loads in this same image.

ARG BUN_IMAGE=oven/bun:1.3.13-alpine@sha256:4de475389889577f346c636f956b42a5c31501b654664e9ae5726f94d7bb5349
ARG NODE_IMAGE=node:22-alpine@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694

FROM ${NODE_IMAGE} AS nodebin

FROM ${BUN_IMAGE} AS deps
WORKDIR /app
COPY package.json bun.lock turbo.json tsconfig.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY apps/mobile/package.json apps/mobile/package.json
COPY packages/ap/package.json packages/ap/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/libs/package.json packages/libs/package.json
COPY packages/markdown/package.json packages/markdown/package.json
COPY packages/snowflake/package.json packages/snowflake/package.json
COPY packages/types/package.json packages/types/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/validation/package.json packages/validation/package.json
RUN bun install --frozen-lockfile --filter x-log --filter @xlog/web --filter @xlog/api --filter @xlog/worker

FROM deps AS build
COPY --from=nodebin /usr/local/bin/node /usr/local/bin/node
COPY apps/api apps/api
COPY apps/web apps/web
COPY apps/worker apps/worker
COPY packages packages
ENV NEXT_TELEMETRY_DISABLED=1
# Next's production build and `next start` both crash under Bun 1.3.13
# while loading its compiled server runtime. Node runs those two. The API
# bundle is still built with Bun, and the API and worker still start with Bun.
RUN bun run --filter @xlog/api build \
    && if [ -x apps/web/node_modules/next/dist/bin/next ]; then NEXT=/app/apps/web/node_modules/next/dist/bin/next; \
       elif [ -x node_modules/next/dist/bin/next ]; then NEXT=/app/node_modules/next/dist/bin/next; \
       else echo "next CLI not installed" >&2; exit 1; fi \
    && cd apps/web && /usr/local/bin/node "$NEXT" build \
    && rm -rf /app/.turbo /app/apps/web/.next/cache

FROM ${BUN_IMAGE} AS run
COPY --from=nodebin /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
# Do not set PORT. The API defaults to 8080 and `next start` defaults to 3000.
# One PORT value would put both processes on the same port.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOME=/tmp \
    XDG_CONFIG_HOME=/tmp \
    XDG_CACHE_HOME=/tmp
COPY --from=build --chown=bun:bun /app /app
# WORKDIR creates /app as root. --chown applies to the copied tree, not that directory.
RUN chown bun:bun /app
USER bun
EXPOSE 8080 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:8080/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["bun", "run", "start"]
