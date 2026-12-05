# Docker Compose

Production and dev compose files. Secret rotation and the rollout order are in [docs/ops/HARDENING.md](../../docs/ops/HARDENING.md). Do not deploy the production file until that rotation is done.

## Files

| File | Role |
| --- | --- |
| `docker-compose.yml` | Split web, api, and worker images. Postgres and Redis are not published. |
| `docker-compose.dev.yml` | Bind-mounted Bun watch. Every published port is on `127.0.0.1`. |
| `.env.example` | Copy to `.env` (gitignored). Holds `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, and the other `${VAR:?}` values. |
| `env/api.env.example` | Optional API secrets (SMTP, S3, MCP, OpenAI). Copy to `env/api.env`. |
| `env/worker.env.example` | Optional worker telemetry. Copy to `env/worker.env`. |

Passwords must be hex (`openssl rand -hex 24`). The web service does not load either env file.

## Production

```bash
cp .env.example .env
chmod 600 .env
# fill .env. See docs/ops/HARDENING.md. Rotate production secrets first.
docker compose --env-file .env build
docker compose --env-file .env up -d
```

From the repo root, `make build` and `make up` call the same file.

Published on this host only:

- Web: `127.0.0.1:3000`
- API: `127.0.0.1:8080`

Postgres and Redis have no host ports. The web container is not on the database network.

## Development

```bash
cp .env.example .env
# set POSTGRES_PASSWORD and REDIS_PASSWORD
docker compose -f docker-compose.dev.yml --env-file .env up
```

`make dev` from the repo root does the same.

- API: http://127.0.0.1:8080
- Web: http://127.0.0.1:3000
- Postgres: `127.0.0.1:5432`
- Redis: `127.0.0.1:6379` (authenticated)

Do not start this file while another Redis is already bound to `127.0.0.1:6379`.

The web container runs `next dev` on port 3000. It does not receive `DATABASE_URL`, `SESSION_SECRET`, or the compose env file.

`make dev-watch` uses Compose watch (Compose v2.22+). `make dev-stop` stops the dev file.
