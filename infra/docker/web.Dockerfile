# syntax=docker/dockerfile:1
# Next.js standalone image. The build uses Debian Bun so sharp's glibc binary
# matches the distroless runtime. An Alpine build would trace the musl binary
# and image optimization would fail on Debian.
# Digests pinned 2026-12-05. See docs/ops/HARDENING.md.

ARG BUN_IMAGE=oven/bun:1.3.13@sha256:87416c977a612a204eb54ab9f3927023c2a3c971f4f345a01da08ea6262ae30e
ARG NODE_IMAGE=node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb
ARG RUN_IMAGE=gcr.io/distroless/nodejs22-debian12:nonroot@sha256:13593b7570658e8477de39e2f4a1dd25db2f836d68a0ba771251572d23bb4f8e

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
RUN bun install --frozen-lockfile --filter @xlog/web

FROM deps AS build
COPY --from=nodebin /usr/local/bin/node /usr/local/bin/node
COPY apps/web apps/web
COPY packages packages
ARG BACKEND_API_URL=http://api:8080
ARG NEXT_PUBLIC_LANDING_FIELD=
ARG NEXT_PUBLIC_POSTHOG_ENABLED=
ARG NEXT_PUBLIC_POSTHOG_KEY=
ARG NEXT_PUBLIC_POSTHOG_HOST=
ENV BACKEND_API_URL=${BACKEND_API_URL} \
    NEXT_PUBLIC_LANDING_FIELD=${NEXT_PUBLIC_LANDING_FIELD} \
    NEXT_PUBLIC_POSTHOG_ENABLED=${NEXT_PUBLIC_POSTHOG_ENABLED} \
    NEXT_PUBLIC_POSTHOG_KEY=${NEXT_PUBLIC_POSTHOG_KEY} \
    NEXT_PUBLIC_POSTHOG_HOST=${NEXT_PUBLIC_POSTHOG_HOST} \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production
# Bun 1.3.13 crashes while Next collects page data
# ("Expected CommonJS module to have a function wrapper"). The CLI shebang
# is node, and /usr/local/bin is ahead of Bun's node-to-bun shim.
RUN set -eu; \
    if [ -x apps/web/node_modules/next/dist/bin/next ]; then NEXT=/app/apps/web/node_modules/next/dist/bin/next; \
    elif [ -x node_modules/next/dist/bin/next ]; then NEXT=/app/node_modules/next/dist/bin/next; \
    else echo "next CLI not installed" >&2; exit 1; fi; \
    cd apps/web && /usr/local/bin/node "$NEXT" build

FROM ${RUN_IMAGE} AS run
WORKDIR /app
COPY --from=build --chown=nonroot:nonroot /app/apps/web/.next/standalone /app
COPY --from=build --chown=nonroot:nonroot /app/apps/web/.next/static /app/apps/web/.next/static
COPY --from=build --chown=nonroot:nonroot /app/apps/web/public /app/apps/web/public
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    NEXT_TELEMETRY_DISABLED=1 \
    BACKEND_API_URL=http://api:8080
USER nonroot
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/login').then((r)=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"]
CMD ["apps/web/server.js"]
