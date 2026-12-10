import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import { refreshGoogleToken } from "@/lib/google-oauth";

// Read-only access: the dashboard can see Gmail and Calendar but never send, edit or delete.
const SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
].join(" ");

// Edge-safe settings shared by the middleware and the server (auth.ts adds database work).
export const authConfig = {
  providers: [
    Google({
      authorization: { params: { scope: SCOPES, access_type: "offline", prompt: "consent" } },
    }),
  ],
  pages: { signIn: "/signin", error: "/signin" },
  callbacks: {
    // One-person app: only ALLOWED_EMAIL may sign in.
    signIn({ profile }) {
      const allowed = process.env.ALLOWED_EMAIL?.toLowerCase().trim();
      return !allowed || profile?.email?.toLowerCase() === allowed;
    },
    // Google tokens live only in the encrypted, httpOnly session cookie.
    async jwt({ token, account }) {
      if (account) {
        return { ...token, accessToken: account.access_token, refreshToken: account.refresh_token, expiresAt: account.expires_at };
      }
      if (Date.now() < (Number(token.expiresAt) || 0) * 1000 - 60_000) return token;
      if (!token.refreshToken) return { ...token, error: "RefreshError" };
      try {
        const t = await refreshGoogleToken(String(token.refreshToken));
        return { ...token, accessToken: t.accessToken, expiresAt: t.expiresAt, refreshToken: t.refreshToken ?? token.refreshToken, error: undefined };
      } catch {
        return { ...token, error: "RefreshError" };
      }
    },
    // The session sent to the browser never includes the Google tokens.
    async session({ session, token }) {
      return { ...session, error: token.error as string | undefined };
    },
  },
} satisfies NextAuthConfig;
