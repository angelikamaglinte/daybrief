import "server-only";
import { cookies, headers } from "next/headers";
import { getToken } from "next-auth/jwt";
import { refreshGoogleToken } from "./google-oauth";

const memo = new Map<string, { token: string; exp: number }>();

/** The owner's Google access token, read from the encrypted session cookie on the server only. */
export async function getGoogleAccessToken(): Promise<string | null> {
  const secureCookie = (await cookies()).has("__Secure-authjs.session-token");
  const jwt = await getToken({
    req: { headers: await headers() } as unknown as Request,
    secret: process.env.AUTH_SECRET!,
    secureCookie,
  });
  if (!jwt) return null;
  const now = Math.floor(Date.now() / 1000);
  if (jwt.accessToken && Number(jwt.expiresAt) - 60 > now) return String(jwt.accessToken);
  // The cookie can still hold an expired token for one request after it lapses: refresh here too.
  const rt = jwt.refreshToken ? String(jwt.refreshToken) : null;
  if (!rt) return null;
  const hit = memo.get(rt);
  if (hit && hit.exp - 60 > now) return hit.token;
  try {
    const t = await refreshGoogleToken(rt);
    memo.set(rt, { token: t.accessToken, exp: t.expiresAt });
    return t.accessToken;
  } catch {
    return null;
  }
}
