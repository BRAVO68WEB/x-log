# syntax=docker/dockerfile:1
# API image. Runs TypeScript with Bun so packages/db can load migration files
# from disk. Digest pinned 2026-12-05.
# See docs/ops/HARDENING.md before this image is deployed.

ARG BUN_IMAGE=oven/bun:1.3.13-alpine@sha256:4de475389889577f346c636f956b42a5c31501b654664e9ae5726f94d7bb5349

FROM ${BUN_IMAGE} AS deps
WORKDIR /app
COPY package.json bun.lock tsconfig.json ./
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
# @xlog/config imports dotenv, so that dependency has to be declared on the
# package. A filtered production install does not see the repo-root package.
RUN bun install --frozen-lockfile --production --filter @xlog/api

FROM deps AS run
COPY apps/api apps/api
COPY packages packages
ENV NODE_ENV=production \
    HOME=/tmp \
    XDG_CONFIG_HOME=/tmp \
    XDG_CACHE_HOME=/tmp \
    PORT=8080
RUN chown -R bun:bun /app
USER bun
WORKDIR /app/apps/api
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:8080/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["bun", "run", "src/index.ts"]
