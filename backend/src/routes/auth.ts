import { randomUUID } from "node:crypto";
import { Agent } from "node:https";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { asyncHandler } from "../async-handler.js";
import { config } from "../config.js";
import { inTransaction, pool } from "../db.js";
import { HttpError } from "../errors.js";
import { requireAuth } from "../auth/middleware.js";
import { createOneTimeToken, hashOneTimeToken, issueAccessToken } from "../auth/tokens.js";
import type { AuthenticatedUser } from "../auth/types.js";

const router = Router();
const googleClient = new OAuth2Client(
  {
    clientId: config.GOOGLE_CLIENT_ID,
    clientSecret: config.GOOGLE_CLIENT_SECRET,
    redirectUri: config.GOOGLE_CALLBACK_URL,
    transporterOptions: { agent: new Agent({ family: 4 }) },
  },
);
const emailSchema = z.string().email().max(254).transform((value) => value.trim().toLowerCase());
const registrationSchema = z.object({
  displayName: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: z.string().min(12).max(128),
});
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

function publicUser(user: AuthenticatedUser) {
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    role: user.role,
  };
}

function createSession(user: AuthenticatedUser) {
  const { token } = issueAccessToken(user.id);
  return { ok: true, token, user: publicUser(user) };
}

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const body = registrationSchema.safeParse(req.body);
    if (!body.success) {
      throw new HttpError(400, "Invalid registration details", {
        issues: body.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const passwordHash = await bcrypt.hash(body.data.password, 12);
    const userId = randomUUID();

    try {
      await pool.query(
        `INSERT INTO users (id, display_name, email, password_hash)
         VALUES ($1, $2, $3, $4)`,
        [userId, body.data.displayName, body.data.email, passwordHash],
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(409, "An account with this email already exists");
      }
      throw error;
    }

    res.status(201).json(
      createSession({
        id: userId,
        displayName: body.data.displayName,
        email: body.data.email,
        role: "user",
      }),
    );
  }),
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const body = loginSchema.safeParse(req.body);
    if (!body.success) {
      throw new HttpError(400, "Invalid login details");
    }

    const result = await pool.query<{
      id: string;
      display_name: string;
      email: string;
      role: "user" | "admin";
      is_disabled: boolean;
      password_hash: string | null;
    }>(
      `SELECT id, display_name, email, role, is_disabled, password_hash
       FROM users WHERE email = $1`,
      [body.data.email],
    );
    const user = result.rows[0];

    if (!user?.password_hash || !(await bcrypt.compare(body.data.password, user.password_hash))) {
      throw new HttpError(401, "Email or password is incorrect");
    }
    if (user.is_disabled) {
      throw new HttpError(403, "This account has been disabled");
    }

    res.json(
      createSession({
        id: user.id,
        displayName: user.display_name,
        email: user.email,
        role: user.role,
      }),
    );
  }),
);

router.get(
  "/google",
  asyncHandler(async (_req, res) => {
    const state = createOneTimeToken();
    await pool.query(
      "INSERT INTO oauth_states (state_hash, expires_at) VALUES ($1, NOW() + INTERVAL '10 minutes')",
      [hashOneTimeToken(state)],
    );
    res.cookie("oauth_state", state, {
      httpOnly: true,
      secure: config.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 10 * 60 * 1000,
      path: "/auth/google/callback",
    });

    const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authorizationUrl.searchParams.set("client_id", config.GOOGLE_CLIENT_ID);
    authorizationUrl.searchParams.set("redirect_uri", config.GOOGLE_CALLBACK_URL);
    authorizationUrl.searchParams.set("response_type", "code");
    authorizationUrl.searchParams.set("scope", "openid email profile");
    authorizationUrl.searchParams.set("state", state);
    authorizationUrl.searchParams.set("prompt", "select_account");
    res.redirect(authorizationUrl.toString());
  }),
);

router.get(
  "/google/callback",
  asyncHandler(async (req, res) => {
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const stateCookie = req.cookies?.oauth_state as string | undefined;
    res.clearCookie("oauth_state", { path: "/auth/google/callback" });

    if (!state || !stateCookie || state !== stateCookie) {
      throw new HttpError(400, "Invalid Google sign-in state");
    }

    const consumedState = await pool.query(
      `DELETE FROM oauth_states
       WHERE state_hash = $1 AND expires_at > NOW()
       RETURNING state_hash`,
      [hashOneTimeToken(state)],
    );
    if (consumedState.rowCount !== 1) {
      throw new HttpError(400, "Google sign-in request expired or was already used");
    }

    const authorizationCode = typeof req.query.code === "string" ? req.query.code : "";
    if (!authorizationCode) {
      throw new HttpError(400, "Google did not return an authorization code");
    }

    let idToken: string | null | undefined;
    try {
      const { tokens } = await googleClient.getToken({
        code: authorizationCode,
        redirect_uri: config.GOOGLE_CALLBACK_URL,
      });
      idToken = tokens.id_token;
    } catch (error) {
      const status = getGoogleResponseStatus(error);
      console.error("Google OAuth token exchange failed", {
        status,
        code: getGoogleErrorCode(error),
      });
      if (status !== undefined && status < 500) {
        throw new HttpError(401, "Google sign-in could not be completed");
      }
      if (status !== undefined || isNetworkError(error)) {
        throw new HttpError(503, "Google sign-in is temporarily unavailable. Please try again.");
      }
      throw error;
    }

    if (typeof idToken !== "string") {
      throw new HttpError(401, "Google did not provide a valid identity token");
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: config.GOOGLE_CLIENT_ID,
    });
    const claims = ticket.getPayload();
    if (
      !claims?.sub ||
      !claims.email ||
      claims.email_verified !== true ||
      !claims.name
    ) {
      throw new HttpError(403, "A verified Google email and profile name are required");
    }

    const email = claims.email.trim().toLowerCase();
    const user = await findOrCreateGoogleUser(claims.sub, email, claims.name);
    if (user.is_disabled) {
      throw new HttpError(403, "This account has been disabled");
    }

    const code = createOneTimeToken();
    await pool.query(
      `INSERT INTO oauth_login_codes (code_hash, user_id, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '2 minutes')`,
      [hashOneTimeToken(code), user.id],
    );
    const redirectUrl = new URL("/login", config.FRONTEND_URL);
    redirectUrl.searchParams.set("code", code);
    res.redirect(redirectUrl.toString());
  }),
);

router.post(
  "/google/exchange",
  asyncHandler(async (req, res) => {
    const code = z.string().min(32).max(128).safeParse(req.body?.code);
    if (!code.success) {
      throw new HttpError(400, "Invalid or expired sign-in code");
    }

    const user = await inTransaction(async (client) => {
      const consumed = await client.query<{ user_id: string }>(
        `UPDATE oauth_login_codes
         SET consumed_at = NOW()
         WHERE code_hash = $1 AND consumed_at IS NULL AND expires_at > NOW()
         RETURNING user_id`,
        [hashOneTimeToken(code.data)],
      );
      if (consumed.rowCount !== 1) {
        throw new HttpError(400, "Invalid or expired sign-in code");
      }
      const result = await client.query<{
        id: string;
        display_name: string;
        email: string;
        role: "user" | "admin";
        is_disabled: boolean;
      }>(
        "SELECT id, display_name, email, role, is_disabled FROM users WHERE id = $1",
        [consumed.rows[0]!.user_id],
      );
      const row = result.rows[0];
      if (!row || row.is_disabled) {
        throw new HttpError(403, "This account has been disabled");
      }
      return {
        id: row.id,
        displayName: row.display_name,
        email: row.email,
        role: row.role,
      } satisfies AuthenticatedUser;
    });

    res.json(createSession(user));
  }),
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ ok: true, user: publicUser(req.user!) });
  }),
);

router.post(
  "/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    await pool.query(
      `INSERT INTO revoked_tokens (token_id, user_id, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (token_id) DO NOTHING`,
      [req.tokenId, req.user!.id, req.tokenExpiresAt],
    );
    res.status(204).end();
  }),
);

async function findOrCreateGoogleUser(
  googleSubject: string,
  email: string,
  displayName: string,
): Promise<{
  id: string;
  is_disabled: boolean;
}> {
  return inTransaction(async (client) => {
    const bySubject = await client.query<{
      id: string;
      google_subject: string | null;
      is_disabled: boolean;
    }>("SELECT id, google_subject, is_disabled FROM users WHERE google_subject = $1 FOR UPDATE", [
      googleSubject,
    ]);
    let user = bySubject.rows[0];

    if (!user) {
      const byEmail = await client.query<{
        id: string;
        google_subject: string | null;
        is_disabled: boolean;
      }>("SELECT id, google_subject, is_disabled FROM users WHERE email = $1 FOR UPDATE", [email]);
      user = byEmail.rows[0];

      if (user && user.google_subject && user.google_subject !== googleSubject) {
        throw new HttpError(409, "This email is already linked to another Google account");
      }
    }

    const isAdmin = email === config.ADMIN_EMAIL;
    if (user) {
      await client.query(
        `UPDATE users
         SET google_subject = $1,
             display_name = $2,
             role = CASE WHEN $3 THEN 'admin' ELSE role END,
             updated_at = NOW()
         WHERE id = $4`,
        [googleSubject, displayName, isAdmin, user.id],
      );
      return { id: user.id, is_disabled: user.is_disabled };
    }

    const id = randomUUID();
    await client.query(
      `INSERT INTO users (id, display_name, email, google_subject, role)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, displayName, email, googleSubject, isAdmin ? "admin" : "user"],
    );
    return { id, is_disabled: false };
  });
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

function getGoogleResponseStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("response" in error)) {
    return undefined;
  }
  const response = error.response;
  return typeof response === "object" &&
    response !== null &&
    "status" in response &&
    typeof response.status === "number"
    ? response.status
    : undefined;
}

function getGoogleErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  return typeof error.code === "string" ? error.code : undefined;
}

function isNetworkError(error: unknown): boolean {
  const code = getGoogleErrorCode(error);
  return code !== undefined &&
    ["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(code);
}

export default router;
