import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { config } from "../config.ts";

const key = new TextEncoder().encode(config.JWT_SECRET);

export const createAccessToken = (userId: string) =>
  new SignJWT().setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("15m").sign(key);

export async function readAccessToken(token: string): Promise<string | null> {
  try {
    return (await jwtVerify(token, key, { algorithms: ["HS256"] })).payload.sub ?? null;
  } catch {
    return null;
  }
}

export const randomToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
