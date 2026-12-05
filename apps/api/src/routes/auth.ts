import { Hono } from "hono";
import { describeRoute, resolver, validator } from "hono-openapi";
import {
  LoginSchema,
  MobileAuthResponseSchema,
  UserResponseSchema,
  OIDCCallbackQuerySchema,
  OIDCLinkAccountSchema,
  OIDCAccountResponseSchema,
} from "@xlog/validation";
import { getDb } from "@xlog/db";
import bcrypt from "bcryptjs";
import {
  createSession,
  createMobileToken,
  getMobileTokenExpiryIso,
  setSessionCookie,
  clearSessionCookie,
  sessionMiddleware,
  requireAuth,
  revokeSession,
} from "../middleware/session";
import { createPkcePair, getOIDCClient } from "@xlog/libs";
import { getEnv, isWebOidcConfigured } from "@xlog/config";
import { safeAppPath } from "../lib/app-path";
import { clearOidcStateCookie, readOidcStateCookie, setOidcStateCookie } from "../lib/oidc-state";
import { z } from "zod";
import {
  getRegistrationStatus,
  registerPublicAuthor,
  verifyEmailToken,
} from "../lib/registration";
import { checkRateLimit, clientKeyFromRequest } from "../lib/rate-limit";

async function authenticateUser(username: string, password: string) {
  const db = getDb();

  const user = await db
    .selectFrom("users")
    .selectAll()
    .where("username", "=", username)
    .executeTakeFirst();

  if (!user || !user.password_hash) {
    return null;
  }

  if (user.is_active === false) {
    return null;
  }

  const isValid = await bcrypt.compare(password, user.password_hash);
  if (!isValid) {
    return null;
  }

  if (user.email_verified === false) {
    return { ...user, email_verified: false as const };
  }

  return user;
}

export const authRoutes = new Hono().use("*", sessionMiddleware);

const RegisterSchema = z.object({
  username: z.string().min(3).max(32),
  password: z.string().min(8).max(128),
  email: z.string().email().optional().nullable(),
  full_name: z.string().max(120).optional().nullable(),
});

authRoutes.get("/registration-status", async (c) => {
  return c.json(await getRegistrationStatus());
});

authRoutes.post(
  "/register",
  validator("json", RegisterSchema),
  async (c) => {
    const ip = clientKeyFromRequest(c);
    const rl = checkRateLimit(`register:${ip}`, { limit: 5, windowMs: 60 * 60 * 1000 });
    if (!rl.ok) {
      return c.json(
        { error: `Too many registration attempts. Retry in ${rl.retryAfterSec}s` },
        429
      );
    }

    const body = c.req.valid("json");
    try {
      const user = await registerPublicAuthor({
        username: body.username,
        password: body.password,
        email: body.email,
        fullName: body.full_name,
      });

      if (user.email_verified !== false) {
        const sessionToken = await createSession(user.id);
        setSessionCookie(c, sessionToken);
      }

      return c.json(
        {
          id: user.id,
          username: user.username,
          role: user.role,
          actor_url: user.actor_url,
          email_verification_required: user.email_verified === false,
          message:
            user.email_verified === false
              ? "Account created. Check your email to verify your account."
              : "Account created",
        },
        201
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Registration failed";
      const status = msg.includes("closed")
        ? 403
        : msg.includes("limit")
          ? 403
          : msg.includes("taken") || msg.includes("Username")
            ? 400
            : 400;
      return c.json({ error: msg }, status);
    }
  }
);

authRoutes.post(
  "/verify-email",
  validator("json", z.object({ token: z.string().min(1) })),
  async (c) => {
    const ip = clientKeyFromRequest(c);
    const rl = checkRateLimit(`verify-email:${ip}`, { limit: 20, windowMs: 60 * 60 * 1000 });
    if (!rl.ok) {
      return c.json({ error: "Too many attempts" }, 429);
    }
    const { token } = c.req.valid("json");
    try {
      const ok = await verifyEmailToken(token);
      if (!ok) return c.json({ error: "Invalid or expired token" }, 400);
      return c.json({ message: "Email verified" });
    } catch {
      return c.json({ error: "Verification failed" }, 400);
    }
  }
);

authRoutes.post(
  "/login",
  describeRoute({
    description: "Login with username and password",
    tags: ["auth"],
    responses: {
      200: {
        description: "Login successful",
        content: {
          "application/json": {
            schema: resolver(UserResponseSchema),
          },
        },
      },
      401: {
        description: "Invalid credentials",
      },
    },
  }),
  validator("json", LoginSchema),
  async (c) => {
    // Defense-in-depth: middleware already limits by IP; keep route-level too
    // so direct mounts / tests still get a budget.
    const ip = clientKeyFromRequest(c);
    const rl = checkRateLimit(`route-login:${ip}`, {
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.ok) {
      return c.json(
        { error: `Too many login attempts. Retry in ${rl.retryAfterSec}s` },
        429
      );
    }

    const { username, password } = c.req.valid("json");
    const user = await authenticateUser(username, password);

    if (!user) {
      return c.json({ error: "Invalid credentials" }, 401);
    }
    if (user.email_verified === false) {
      return c.json({ error: "Email not verified" }, 403);
    }

    const sessionToken = await createSession(user.id);
    setSessionCookie(c, sessionToken);

    return c.json({
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      created_at: user.created_at.toISOString(),
    });
  }
);

authRoutes.post(
  "/mobile/login",
  describeRoute({
    description: "Login with username and password for native mobile clients",
    tags: ["auth"],
    responses: {
      200: {
        description: "Mobile login successful",
        content: {
          "application/json": {
            schema: resolver(MobileAuthResponseSchema),
          },
        },
      },
      401: {
        description: "Invalid credentials",
      },
    },
  }),
  validator("json", LoginSchema),
  async (c) => {
    const ip = clientKeyFromRequest(c);
    const rl = checkRateLimit(`route-mobile-login:${ip}`, {
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.ok) {
      return c.json(
        { error: `Too many login attempts. Retry in ${rl.retryAfterSec}s` },
        429
      );
    }

    const { username, password } = c.req.valid("json");
    const user = await authenticateUser(username, password);

    if (!user) {
      return c.json({ error: "Invalid credentials" }, 401);
    }
    if (user.email_verified === false) {
      return c.json({ error: "Email not verified" }, 403);
    }

    const token = await createMobileToken(user.id);
    const expiresAt = getMobileTokenExpiryIso();

    return c.json({
      token,
      expires_at: expiresAt,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        created_at: user.created_at.toISOString(),
      },
    });
  }
);

authRoutes.post(
  "/mobile/logout",
  describeRoute({
    description: "Logout mobile bearer session",
    tags: ["auth"],
    responses: {
      200: {
        description: "Logout successful",
      },
      401: {
        description: "Unauthorized",
      },
    },
  }),
  requireAuth,
  async (c) => {
    const sessionId = c.get("sessionId");
    if (sessionId) await revokeSession(sessionId);
    return c.json({ message: "Logged out" });
  }
);

authRoutes.post(
  "/logout",
  describeRoute({
    description: "Logout current user",
    tags: ["auth"],
    responses: {
      200: {
        description: "Logout successful",
      },
    },
  }),
  async (c) => {
    const sessionId = c.get("sessionId");
    if (sessionId) await revokeSession(sessionId);
    clearSessionCookie(c);
    return c.json({ message: "Logged out" });
  }
);

// OIDC Login Initiation
authRoutes.get(
  "/oidc/login",
  describeRoute({
    description: "Initiate OIDC login flow",
    tags: ["auth"],
    responses: {
      200: {
        description: "OIDC authorization URL",
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                auth_url: {
                  type: "string",
                  description: "URL to redirect to for OIDC authentication",
                },
              },
              required: ["auth_url"],
            },
          },
        },
      },
    },
  }),
  async (c) => {
    if (!isWebOidcConfigured(getEnv())) {
      return c.json({ error: "OIDC web login is not configured" }, 503);
    }
    const oidcClient = getOIDCClient();
    const state = crypto.randomUUID();
    const nonce = crypto.randomUUID();
    const pkce = createPkcePair();
    setOidcStateCookie(c, state, nonce, pkce.verifier);
    const authUrl = await oidcClient.getAuthorizationUrl(state, nonce, pkce.challenge);

    return c.json({ auth_url: authUrl });
  }
);

// OIDC Callback Handler
authRoutes.get(
  "/oidc/callback",
  describeRoute({
    description:
      "OIDC callback handler with auto-linking, manual linking, or account linking for logged-in users",
    tags: ["auth"],
    responses: {
      200: {
        description: "OIDC callback result",
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                action: {
                  type: "string",
                  enum: ["login", "link", "pending_link", "already_linked", "error"],
                  description: "Action taken by the callback",
                },
                redirect_url: {
                  type: "string",
                  description: "URL to redirect to (frontend should handle)",
                },
                user: {
                  type: "object",
                  description: "User data if logged in or linked",
                  properties: {
                    id: { type: "string" },
                    username: { type: "string" },
                    email: { type: "string" },
                    role: { type: "string" },
                  },
                },
                link_state: {
                  type: "string",
                  description: "Pending link state for manual linking",
                },
                error: {
                  type: "string",
                  description: "Error message if action is 'error'",
                },
              },
              required: ["action", "redirect_url"],
            },
          },
        },
      },
      400: {
        description: "Invalid callback parameters",
      },
    },
  }),
  async (c) => {
    const env = getEnv();
    if (!isWebOidcConfigured(env)) {
      return c.json(
        {
          action: "error",
          redirect_url: "/login?error=oidc_not_configured",
          error: "OIDC web login is not configured",
        },
        503
      );
    }
    const db = getDb();
    const oidcClient = getOIDCClient();
    const currentUser = c.get("user"); // Check if user is already logged in

    const code = c.req.query("code");
    const state = c.req.query("state");
    const error = c.req.query("error");
    const errorDescription = c.req.query("error_description");

    // Handle OIDC errors
    if (error) {
      console.error("OIDC error:", error, errorDescription);
      return c.json(
        {
          action: "error",
          redirect_url: safeAppPath(
            `/login?error=oidc_failed&description=${encodeURIComponent(errorDescription || error)}`
          ),
          error: errorDescription || error,
        },
        400
      );
    }

    if (!code || !state) {
      return c.json(
        {
          action: "error",
          redirect_url: "/login?error=invalid_callback",
          error: "Missing code or state parameter",
        },
        400
      );
    }

    const bound = readOidcStateCookie(c);
    clearOidcStateCookie(c);
    if (!bound || bound.state !== state) {
      return c.json(
        {
          action: "error",
          redirect_url: "/login?error=invalid_callback",
          error: "OIDC state mismatch",
        },
        400
      );
    }

    try {
      const userInfo = await oidcClient.completeFlow(code, bound.nonce, bound.verifier);
      const providerAccountId = userInfo.sub;
      const email = typeof userInfo.email === "string" ? userInfo.email : undefined;
      const discoveryUrl = env.OIDC_DISCOVERY_URL;
      if (!discoveryUrl) {
        return c.json(
          {
            action: "error",
            redirect_url: "/login?error=oidc_not_configured",
            error: "OIDC web login is not configured",
          },
          503
        );
      }
      const discoveryHost = new URL(discoveryUrl).hostname;
      const issuer = typeof userInfo.iss === "string" && userInfo.iss ? userInfo.iss : "";
      // Account key is the verified issuer + sub. Hostname remains so older rows still match.
      const provider = issuer || discoveryHost;
      const providerKeys = [...new Set([provider, discoveryHost].filter(Boolean))];

      // Check if OIDC account is already linked
      const existingOIDCAccount = await db
        .selectFrom("oidc_accounts")
        .selectAll()
        .where("provider", "in", providerKeys)
        .where("provider_account_id", "=", providerAccountId)
        .executeTakeFirst();

      // Case 1: User is already logged in
      if (currentUser) {
        if (existingOIDCAccount) {
          if (existingOIDCAccount.user_id === currentUser.id) {
            // OIDC account already linked to current user
            return c.json({
              action: "already_linked",
              redirect_url: safeAppPath("/settings"),
              user: {
                id: currentUser.id,
                username: currentUser.username,
                email: currentUser.email,
                role: currentUser.role,
              },
            });
          } else {
            // OIDC account linked to a different user
            return c.json(
              {
                action: "error",
                redirect_url: safeAppPath("/settings"),
                error: "This OIDC account is already linked to another user",
              },
              400
            );
          }
        }

        // Link OIDC account to current logged-in user
        await db
          .insertInto("oidc_accounts")
          .values({
            id: crypto.randomUUID(),
            user_id: currentUser.id,
            provider,
            provider_account_id: providerAccountId,
            email: email,
            email_verified: userInfo.email_verified || false,
            name: userInfo.name || userInfo.preferred_username || null,
            picture: userInfo.picture || null,
          })
          .execute();

        return c.json({
          action: "link",
          redirect_url: safeAppPath("/settings"),
          user: {
            id: currentUser.id,
            username: currentUser.username,
            email: currentUser.email,
            role: currentUser.role,
          },
        });
      }

      // Case 2: User is not logged in
      if (existingOIDCAccount) {
        // Auto-login: OIDC account already linked
        const user = await db
          .selectFrom("users")
          .selectAll()
          .where("id", "=", existingOIDCAccount.user_id)
          .executeTakeFirst();

        if (user) {
          if (user.email_verified === false) {
            return c.json(
              {
                action: "error",
                redirect_url: "/login?error=email_not_verified",
                error: "Email not verified",
              },
              403
            );
          }
          const sessionToken = await createSession(user.id);
          setSessionCookie(c, sessionToken);
          return c.json({
            action: "login",
            redirect_url: safeAppPath("/"),
            user: {
              id: user.id,
              username: user.username,
              email: user.email,
              role: user.role,
            },
          });
        }
      }

      // Check if email matches an existing user for auto-linking
      if (email) {
        const existingUser = await db
          .selectFrom("users")
          .selectAll()
          .where("email", "=", email)
          .executeTakeFirst();

        if (existingUser && userInfo.email_verified === true) {
          await db
            .insertInto("oidc_accounts")
            .values({
              id: crypto.randomUUID(),
              user_id: existingUser.id,
              provider,
              provider_account_id: providerAccountId,
              email: email,
              email_verified: true,
              name: userInfo.name || userInfo.preferred_username || null,
              picture: userInfo.picture || null,
            })
            .execute();

          if (existingUser.email_verified === false) {
            await db
              .updateTable("users")
              .set({ email_verified: true, updated_at: new Date() })
              .where("id", "=", existingUser.id)
              .execute();
          }

          const sessionToken = await createSession(existingUser.id);
          setSessionCookie(c, sessionToken);
          return c.json({
            action: "login",
            redirect_url: safeAppPath("/?linked=success"),
            user: {
              id: existingUser.id,
              username: existingUser.username,
              email: existingUser.email,
              role: existingUser.role,
            },
          });
        }
      }

      // No auto-link possible: Create pending link for manual linking
      const linkState = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

      await db
        .insertInto("oidc_pending_links")
        .values({
          id: crypto.randomUUID(),
          state: linkState,
          provider,
          provider_account_id: providerAccountId,
          email: email || null,
          name: userInfo.name || userInfo.preferred_username || null,
          picture: userInfo.picture || null,
          email_verified: userInfo.email_verified || false,
          oidc_data: userInfo as any,
          expires_at: expiresAt,
        })
        .execute();

      return c.json({
        action: "pending_link",
        redirect_url: safeAppPath(
          `/login/link?state=${linkState}&email=${encodeURIComponent(email || "")}`
        ),
        link_state: linkState,
      });
    } catch (error) {
      console.error("OIDC callback error:", error);
      return c.json(
        {
          action: "error",
          redirect_url: safeAppPath("/login?error=oidc_processing_failed"),
          error: error instanceof Error ? error.message : "OIDC processing failed",
        },
        500
      );
    }
  }
);

// Manual Account Linking
authRoutes.post(
  "/oidc/link",
  describeRoute({
    description:
      "Manually link OIDC account to existing xLog account. If user is logged in, password is not required.",
    tags: ["auth"],
    responses: {
      200: {
        description: "Account linked successfully",
        content: {
          "application/json": {
            schema: resolver(UserResponseSchema),
          },
        },
      },
      400: {
        description: "Invalid request",
      },
      401: {
        description: "Invalid credentials or unauthorized",
      },
      404: {
        description: "Pending link not found or expired",
      },
    },
  }),
  validator("json", OIDCLinkAccountSchema),
  async (c) => {
    const { email, password, state } = c.req.valid("json");
    const db = getDb();
    const currentUser = c.get("user"); // Check if user is already logged in

    // Find pending link
    const pendingLink = await db
      .selectFrom("oidc_pending_links")
      .selectAll()
      .where("state", "=", state)
      .where("expires_at", ">", new Date())
      .executeTakeFirst();

    if (!pendingLink) {
      return c.json({ error: "Pending link not found or expired" }, 404);
    }

    let user;

    // If user is already logged in, link to their account
    if (currentUser) {
      user = await db
        .selectFrom("users")
        .selectAll()
        .where("id", "=", currentUser.id)
        .executeTakeFirst();

      if (!user) {
        return c.json({ error: "User not found" }, 404);
      }

      // Verify email matches if provided
      if (email && user.email !== email) {
        return c.json({ error: "Email does not match your account" }, 400);
      }
    } else {
      // User is not logged in - require password verification
      if (!email || !password) {
        return c.json({ error: "Email and password are required when not logged in" }, 400);
      }

      user = await db.selectFrom("users").selectAll().where("email", "=", email).executeTakeFirst();

      if (!user || !user.password_hash) {
        return c.json({ error: "Invalid credentials" }, 401);
      }

      const isValid = await bcrypt.compare(password, user.password_hash);
      if (!isValid) {
        return c.json({ error: "Invalid credentials" }, 401);
      }
    }

    // Check if this OIDC account is already linked to another user
    const existingLink = await db
      .selectFrom("oidc_accounts")
      .selectAll()
      .where("provider", "=", pendingLink.provider)
      .where("provider_account_id", "=", pendingLink.provider_account_id)
      .executeTakeFirst();

    if (existingLink) {
      if (existingLink.user_id === user.id) {
        // Already linked to this user - just delete pending link
        await db.deleteFrom("oidc_pending_links").where("id", "=", pendingLink.id).execute();

        return c.json({
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
          created_at: user.created_at.toISOString(),
        });
      }
      return c.json({ error: "OIDC account already linked to another user" }, 400);
    }

    // Create OIDC account link
    await db
      .insertInto("oidc_accounts")
      .values({
        id: crypto.randomUUID(),
        user_id: user.id,
        provider: pendingLink.provider,
        provider_account_id: pendingLink.provider_account_id,
        email: pendingLink.email,
        email_verified: pendingLink.email_verified,
        name: pendingLink.name,
        picture: pendingLink.picture,
      })
      .execute();

    // Delete pending link
    await db.deleteFrom("oidc_pending_links").where("id", "=", pendingLink.id).execute();

    if (!currentUser) {
      if (user.email_verified === false) {
        return c.json({ error: "Email not verified" }, 403);
      }
      const sessionToken = await createSession(user.id);
      setSessionCookie(c, sessionToken);
    }

    return c.json({
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      created_at: user.created_at.toISOString(),
    });
  }
);

// Get linked OIDC accounts for current user
authRoutes.get(
  "/oidc/accounts",
  describeRoute({
    description: "Get OIDC accounts linked to current user",
    tags: ["auth"],
    responses: {
      200: {
        description: "List of linked OIDC accounts",
        content: {
          "application/json": {
            schema: resolver(OIDCAccountResponseSchema.array()),
          },
        },
      },
      401: {
        description: "Unauthorized",
      },
    },
  }),
  async (c) => {
    const user = c.get("user");
    if (!user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const db = getDb();
    const accounts = await db
      .selectFrom("oidc_accounts")
      .selectAll()
      .where("user_id", "=", user.id)
      .execute();

    return c.json(
      accounts.map((account) => ({
        id: account.id,
        provider: account.provider,
        email: account.email,
        name: account.name,
        created_at: account.created_at.toISOString(),
      }))
    );
  }
);

// Unlink OIDC account
authRoutes.delete(
  "/oidc/accounts/:accountId",
  describeRoute({
    description: "Unlink an OIDC account from current user",
    tags: ["auth"],
    responses: {
      200: {
        description: "Account unlinked successfully",
      },
      401: {
        description: "Unauthorized",
      },
      404: {
        description: "Account not found",
      },
    },
  }),
  async (c) => {
    const user = c.get("user");
    if (!user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const accountId = c.req.param("accountId");
    const db = getDb();

    // Verify account belongs to user
    const account = await db
      .selectFrom("oidc_accounts")
      .selectAll()
      .where("id", "=", accountId)
      .where("user_id", "=", user.id)
      .executeTakeFirst();

    if (!account) {
      return c.json({ error: "Account not found" }, 404);
    }

    // Delete OIDC account link
    await db.deleteFrom("oidc_accounts").where("id", "=", accountId).execute();

    return c.json({ message: "Account unlinked successfully" });
  }
);
