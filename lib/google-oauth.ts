export type RefreshedToken = { accessToken: string; expiresAt: number; refreshToken?: string };

/** Exchange a Google refresh token for a new access token. */
export async function refreshGoogleToken(refreshToken: string): Promise<RefreshedToken> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.AUTH_GOOGLE_ID!,
      client_secret: process.env.AUTH_GOOGLE_SECRET!,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    cache: "no-store",
  });
  const t = await res.json();
  if (!res.ok) throw new Error(t.error_description ?? "Could not refresh Google token");
  return {
    accessToken: t.access_token,
    expiresAt: Math.floor(Date.now() / 1000) + Number(t.expires_in),
    refreshToken: t.refresh_token,
  };
}
