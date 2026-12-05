import "dotenv/config";
import { z } from "zod";
import { parseEncryptionKey } from "./secrets";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string(),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(100).max(120_000).default(5000),
  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).max(600_000).default(15000),
  DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(600_000)
    .default(15000),
  /** OIDC issuer for MCP access tokens. Both this and MCP_OAUTH_RESOURCE must be set. */
  MCP_OAUTH_ISSUER: z.string().url().optional(),
  /** RFC 8707 resource indicator for this MCP server, e.g. https://example.com/mcp */
  MCP_OAUTH_RESOURCE: z.string().url().optional(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  INSTANCE_DOMAIN: z.string().min(1),
  INSTANCE_NAME: z.string().default("x-log"),
  ADMIN_EMAIL: z.string().optional(),
  OPEN_REGISTRATIONS: z
    .string()
    .transform((val) => val === "true")
    .prefault("false"),
  SMTP_URL: z.string().optional(),
  SESSION_SECRET: z.string().min(32),
  /** Instance-wide MCP Bearer key. Per-user keys work without this. */
  MCP_API_KEY: z.string().min(16).optional(),
  /**
   * Explicit MCP toggle: "true" | "false".
   * Default (unset): endpoints stay on so per-user keys can authenticate.
   * SESSION_SECRET is never accepted as an MCP key.
   */
  MCP_ENABLED: z.enum(["true", "false"]).optional(),
  /** Local username write tools act as (defaults to primary admin user). */
  MCP_ACTOR_USERNAME: z.string().min(1).optional(),
  FEDERATION_ENABLED: z
    .string()
    .transform((val) => val !== "false")
    .prefault("true"),
  /** Cap on local author+admin accounts (invite/open reg). Default 10. */
  MAX_LOCAL_AUTHORS: z.coerce.number().int().min(1).max(1000).default(10),
  PORT: z.string().transform(Number).prefault("8080"),
  NEXT_PUBLIC_API_URL: z.string().default("http://localhost:8080"),
  /**
   * Web password login works without these. All four must be set together
   * before the OIDC login routes will run. Production still requires them.
   */
  OIDC_CLIENT_ID: z.string().min(1).optional(),
  OIDC_CLIENT_SECRET: z.string().min(1).optional(),
  OIDC_REDIRECT_URI: z.string().min(1).optional(),
  OIDC_DISCOVERY_URL: z.string().min(1).optional(),

  // First-party analytics (also gated by feature flag "analytics")
  ANALYTICS_SALT: z.string().optional(),
  ANALYTICS_STORE_RAW_IP: z
    .string()
    .transform((v) => v === "true")
    .prefault("false"),
  ANALYTICS_RESPECT_DNT: z
    .string()
    .transform((v) => v !== "false")
    .prefault("true"),
  ANALYTICS_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),

  // OpenTelemetry (opt-in)
  OTEL_ENABLED: z
    .string()
    .transform((v) => v === "true")
    .prefault("false"),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  OTEL_EXPORTER_OTLP_HEADERS: z.string().optional(),
  OTEL_SERVICE_NAME: z.string().default("x-log-api"),
  OTEL_TRACES_SAMPLER_ARG: z.coerce.number().min(0).max(1).default(0.1),

  // PostHog (opt-in; client uses NEXT_PUBLIC_*)
  POSTHOG_ENABLED: z
    .string()
    .transform((v) => v === "true")
    .prefault("false"),
  POSTHOG_KEY: z.string().optional(),
  POSTHOG_HOST: z.string().default("https://us.i.posthog.com"),
  POSTHOG_SERVER_ENABLED: z
    .string()
    .transform((v) => v === "true")
    .prefault("false"),
  NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
  NEXT_PUBLIC_POSTHOG_HOST: z.string().optional(),
  NEXT_PUBLIC_POSTHOG_ENABLED: z.string().optional(),

  // Media storage (local default; S3-compatible for R2/S3/MinIO)
  MEDIA_DRIVER: z.enum(["local", "s3"]).default("local"),
  MEDIA_S3_ENDPOINT: z.string().optional(),
  MEDIA_S3_REGION: z.string().default("auto"),
  MEDIA_S3_BUCKET: z.string().optional(),
  MEDIA_S3_ACCESS_KEY_ID: z.string().optional(),
  MEDIA_S3_SECRET_ACCESS_KEY: z.string().optional(),
  /** Public base URL for objects (no trailing slash), e.g. https://cdn.example.com */
  MEDIA_S3_PUBLIC_URL: z.string().optional(),
  /** Path-style URLs (MinIO / some S3-compatible). Default true when endpoint set. */
  MEDIA_S3_FORCE_PATH_STYLE: z
    .string()
    .transform((v) => v === "true")
    .optional(),
  /** Key prefix inside bucket, e.g. "xlog/" */
  MEDIA_S3_PREFIX: z.string().default(""),

  /**
   * 32-byte AES-256-GCM key, standard base64.
   * Required in production. Encrypts ActivityPub private keys and Nostr secrets.
   */
  DATA_ENCRYPTION_KEY: z.string().min(1).optional(),
  /** Allow AI base URLs that resolve to private addresses (local Ollama). */
  AI_ALLOW_PRIVATE_BASE: z
    .string()
    .transform((v) => v === "true")
    .prefault("false"),
  /**
   * Number of trusted reverse proxies in front of the API.
   * 0 (default) ignores X-Forwarded-For and CF-Connecting-IP.
   */
  TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
});

export type Env = z.infer<typeof envSchema>;

let env: Env | null = null;

export function getEnv(): Env {
  if (!env) {
    const parsed = envSchema.parse(process.env);
    if (parsed.DATA_ENCRYPTION_KEY) {
      parseEncryptionKey(parsed.DATA_ENCRYPTION_KEY);
    } else if (parsed.NODE_ENV === "production") {
      throw new Error("DATA_ENCRYPTION_KEY is required in production");
    }
    if (parsed.NODE_ENV === "production" && !isWebOidcConfigured(parsed)) {
      throw new Error(
        "OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, OIDC_REDIRECT_URI, and OIDC_DISCOVERY_URL are required in production"
      );
    }
    env = parsed;
  }
  return env;
}

export { decryptSecret, encryptSecret, encryptionPrefix, parseEncryptionKey } from "./secrets";
export {
  UnsafeUrlError,
  assertPublicUrl,
  isBlockedIp,
  isHttpUrl,
  safeFetch,
} from "./safe-url";
export type { AssertUrlOptions, SafeFetchOptions } from "./safe-url";

export function validateEnv(): void {
  getEnv();
}

/** True only when web OIDC login has a client id, secret, redirect, and discovery URL. */
export function isWebOidcConfigured(
  value: Pick<Env, "OIDC_CLIENT_ID" | "OIDC_CLIENT_SECRET" | "OIDC_REDIRECT_URI" | "OIDC_DISCOVERY_URL">
): boolean {
  return Boolean(
    value.OIDC_CLIENT_ID &&
      value.OIDC_CLIENT_SECRET &&
      value.OIDC_REDIRECT_URI &&
      value.OIDC_DISCOVERY_URL
  );
}
