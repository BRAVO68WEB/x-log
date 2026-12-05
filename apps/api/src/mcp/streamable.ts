import { Hono, type Context, type ExecutionContext } from "hono";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  mcpAuthMiddleware,
  requireMCPAuth,
  type MCPAuthContext,
} from "../middleware/mcp-auth";
import { createMcpServer } from "./server";
import { isMcpEnabled } from "./context";

/**
 * Streamable HTTP MCP endpoint (official transport).
 * Stateless: new transport + server per request.
 */
export const mcpStreamableRoutes = new Hono();

/**
 * Hono's `executionCtx` getter throws when the host did not pass a Workers
 * ExecutionContext. `@hono/node-server` (this API on Bun and Node) never does.
 * Optional chaining still evaluates the getter, so it cannot guard the access.
 */
function executionContextOrUndefined(c: Context): ExecutionContext | undefined {
  try {
    return c.executionCtx;
  } catch (error) {
    if (error instanceof Error && error.message === "This context has no ExecutionContext") {
      return undefined;
    }
    throw error;
  }
}

function scheduleStatelessClose(c: Context, close: () => Promise<void>): void {
  const run = () =>
    close().catch(() => {
      /* stateless cleanup is best-effort */
    });

  const executionCtx = executionContextOrUndefined(c);
  if (executionCtx) {
    executionCtx.waitUntil(run());
    return;
  }

  queueMicrotask(() => {
    void run();
  });
}

export async function handleStatelessMcp(c: Context, auth: MCPAuthContext): Promise<Response> {
  const server = createMcpServer({
    apiKey: auth.apiKey,
    actor: auth.actor,
    authType: auth.authType,
    scopes: auth.scopes,
  });

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
    enableJsonResponse: true,
  });

  await server.connect(transport);

  const response = await transport.handleRequest(c.req.raw);

  scheduleStatelessClose(c, async () => {
    await transport.close();
    await server.close();
  });

  return response;
}

mcpStreamableRoutes.all("/", mcpAuthMiddleware, requireMCPAuth, async (c) => {
  if (!isMcpEnabled()) {
    return c.json({ error: "MCP disabled" }, 503);
  }

  return handleStatelessMcp(c, c.get("mcpAuth")!);
});
