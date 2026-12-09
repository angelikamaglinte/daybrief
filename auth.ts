import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

// Read-only access: the dashboard can see Gmail and Calendar but never send, edit or delete.
const SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
].join(" ");

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      authorization: { params: { scope: SCOPES, access_type: "offline", prompt: "consent" } },
    }),
  ],
  pages: { signIn: "/signin" },
  callbacks: {
    // Only the address in ALLOWED_EMAIL may sign in: this is a one-person app.
    signIn({ profile }) {
      const allowed = process.env.ALLOWED_EMAIL?.toLowerCase().trim();
      return !allowed || profile?.email?.toLowerCase() === allowed;
    },
    authorized({ auth }) {
      return !!auth;
    },
    async jwt({ token, account }) {
      if (account) {
        return {
          ...token,
          accessToken: account.access_token,
          refreshToken: account.refresh_token,
          expiresAt: account.expires_at,
        };
      }
      if (Date.now() < (Number(token.expiresAt) || 0) * 1000 - 60_000) return token;
      if (!token.refreshToken) return { ...token, error: "RefreshError" };
      try {
        const res = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          body: new URLSearchParams({
            client_id: process.env.AUTH_GOOGLE_ID!,
            client_secret: process.env.AUTH_GOOGLE_SECRET!,
            grant_type: "refresh_token",
            refresh_token: String(token.refreshToken),
          }),
        });
        const t = await res.json();
        if (!res.ok) throw t;
        return {
          ...token,
          accessToken: t.access_token,
          expiresAt: Math.floor(Date.now() / 1000) + t.expires_in,
          refreshToken: t.refresh_token ?? token.refreshToken,
          error: undefined,
        };
      } catch {
        return { ...token, error: "RefreshError" };
      }
    },
    async session({ session, token }) {
      return { ...session, accessToken: token.accessToken as string | undefined, error: token.error as string | undefined };
    },
  },
});
