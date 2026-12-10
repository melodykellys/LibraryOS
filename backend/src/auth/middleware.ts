import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { pool } from "../db.js";
import { HttpError } from "../errors.js";
import type { AuthenticatedUser } from "./types.js";

interface AccessTokenPayload extends JwtPayload {
  sub: string;
  jti: string;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.header("authorization");
    const [scheme, token, ...extra] = header?.split(" ") ?? [];

    if (scheme !== "Bearer" || !token || extra.length > 0) {
      throw new HttpError(401, "Authentication required");
    }

    const verified = jwt.verify(token, process.env.JWT_SECRET ?? "", {
      algorithms: ["HS256"],
      issuer: "studyos-library",
    });

    if (
      typeof verified === "string" ||
      typeof verified.sub !== "string" ||
      typeof verified.jti !== "string" ||
      typeof verified.exp !== "number"
    ) {
      throw new HttpError(401, "Invalid access token");
    }

    const expiresAt = verified.exp;
    if (typeof expiresAt !== "number") {
      throw new HttpError(401, "Invalid access token");
    }

    const payload = verified as AccessTokenPayload;
    const result = await pool.query<{
      id: string;
      display_name: string;
      email: string;
      role: "user" | "admin";
    }>(
      `SELECT u.id, u.display_name, u.email, u.role
       FROM users u
       WHERE u.id = $1
         AND u.is_disabled = FALSE
         AND NOT EXISTS (
           SELECT 1 FROM revoked_tokens r
           WHERE r.token_id = $2 AND r.expires_at > NOW()
         )`,
      [payload.sub, payload.jti],
    );

    if (result.rowCount !== 1) {
      throw new HttpError(401, "Invalid or expired session");
    }

    const row = result.rows[0]!;
    const user: AuthenticatedUser = {
      id: row.id,
      displayName: row.display_name,
      email: row.email,
      role: row.role,
    };

    req.user = user;
    req.tokenId = payload.jti;
    req.tokenExpiresAt = new Date(expiresAt * 1000);
    next();
  } catch (error) {
    if (error instanceof HttpError) {
      next(error);
      return;
    }
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      next(new HttpError(401, "Invalid or expired access token"));
      return;
    }
    next(error);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new HttpError(401, "Authentication required"));
    return;
  }
  if (req.user.role !== "admin") {
    next(new HttpError(403, "Admin access required"));
    return;
  }
  next();
}
