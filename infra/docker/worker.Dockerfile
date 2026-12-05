# syntax=docker/dockerfile:1
# Worker image. Same Bun runtime as the API. Listens on 127.0.0.1:8081 only
# when WORKER_HEALTH_PORT is set. Digest pinned 2026-12-05.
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
# Same filtered production install as the API. dotenv comes in through @xlog/config.
RUN bun install --frozen-lockfile --production --filter @xlog/worker

FROM deps AS run
COPY apps/worker apps/worker
COPY packages packages
ENV NODE_ENV=production \
    HOME=/tmp \
    XDG_CONFIG_HOME=/tmp \
    XDG_CACHE_HOME=/tmp \
    WORKER_HEALTH_PORT=8081 \
    WORKER_HEALTH_HOST=127.0.0.1
RUN chown -R bun:bun /app
USER bun
WORKDIR /app/apps/worker
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:8081/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["bun", "run", "src/index.ts"]
