import { createServer, type IncomingMessage, type ServerResponse } from "http";

/** Loopback health port. Unset means the host process does not listen. */
export function workerHealthPort(env: NodeJS.ProcessEnv = process.env): number | null {
  const raw = env.WORKER_HEALTH_PORT;
  if (!raw) return null;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("WORKER_HEALTH_PORT must be a TCP port");
  }
  return port;
}

export function workerHealthStatus(method: string | undefined, url: string | undefined): number {
  if (method !== "GET") return 404;
  const path = (url || "/").split("?")[0];
  if (path !== "/health" && path !== "/") return 404;
  return 200;
}

function writeHealth(req: IncomingMessage, res: ServerResponse): void {
  const status = workerHealthStatus(req.method, req.url);
  const body = status === 200 ? JSON.stringify({ status: "ok" }) : "not found";
  res.writeHead(status, {
    "content-type": status === 200 ? "application/json" : "text/plain; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(body);
}

/**
 * Binds only when WORKER_HEALTH_PORT is set (the container images set it).
 * Local `bun run dev` leaves it unset so this does not take a host port.
 */
export function startWorkerHealthServer(): void {
  const port = workerHealthPort();
  if (port === null) return;
  const host = process.env.WORKER_HEALTH_HOST || "127.0.0.1";
  const server = createServer(writeHealth);
  server.listen(port, host);
}
