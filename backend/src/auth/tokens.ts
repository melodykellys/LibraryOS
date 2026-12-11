import { createHash, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";     
import { config } from "../config.js";

export function hashOneTimeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createOneTimeToken(): string {
  return randomBytes(32).toString("base64url");
}

export function issueAccessToken(userId: string): { token: string; tokenId: string } {
  const tokenId = randomUUID();
  const token = jwt.sign({}, config.JWT_SECRET, {
    algorithm: "HS256",
    subject: userId,
    jwtid: tokenId,
    issuer: "studyos-library",
    expiresIn: "30m",
  });
  return { token, tokenId };
}
