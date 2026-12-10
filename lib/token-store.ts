import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";
import { db, getSetting, setSetting } from "./db";
import { refreshGoogleToken } from "./google-oauth";

// The Google refresh token, encrypted at rest so routines can read Gmail on schedule.
// The key is derived from AUTH_SECRET, so a database copy alone can't use it.

const key = () => Buffer.from(hkdfSync("sha256", process.env.AUTH_SECRET ?? "", "daybrief", "google-refresh-token", 32));

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function unseal(sealed: string): string | null {
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !body) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

const KEEP = "backgroundAccess"; // "off" when you've turned background access off

export async function backgroundAccessOn(ownerId: string) {
  return (await getSetting(ownerId, KEEP, "on")) !== "off";
}

/** Called at sign-in: keep the refresh token for scheduled runs, unless you've turned that off. */
export async function storeRefreshToken(ownerId: string, refreshToken: string) {
  if (!(await backgroundAccessOn(ownerId))) return;
  const enc = seal(refreshToken);
  await db.googleToken.upsert({ where: { ownerId }, create: { ownerId, enc }, update: { enc } });
}

export async function setBackgroundAccess(ownerId: string, on: boolean) {
  await setSetting(ownerId, KEEP, on ? "on" : "off");
  if (!on) await db.googleToken.deleteMany({ where: { ownerId } });
}

export async function storedTokenInfo(ownerId: string) {
  const t = await db.googleToken.findUnique({ where: { ownerId }, select: { updatedAt: true } });
  return t ? { savedAt: t.updatedAt } : null;
}

export type BackgroundToken = { ok: true; token: string } | { ok: false; reason: "none" | "expired" };

/** A Google access token for scheduled runs, from the stored refresh token. */
export async function backgroundAccessToken(ownerId: string): Promise<BackgroundToken> {
  const row = await db.googleToken.findUnique({ where: { ownerId } });
  const rt = row ? unseal(row.enc) : null;
  if (!rt) return { ok: false, reason: "none" };
  try {
    const t = await refreshGoogleToken(rt);
    if (t.refreshToken && t.refreshToken !== rt) await db.googleToken.update({ where: { ownerId }, data: { enc: seal(t.refreshToken) } });
    return { ok: true, token: t.accessToken };
  } catch {
    return { ok: false, reason: "expired" };
  }
}
