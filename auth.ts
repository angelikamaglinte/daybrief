import NextAuth from "next-auth";
import { authConfig } from "./auth.config";
import { storeRefreshToken } from "@/lib/token-store";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async jwt(params) {
      // At sign-in, keep an encrypted copy of the refresh token so routines can run on schedule.
      // Never block sign-in on it.
      const { account, token } = params;
      const email = (token.email ?? "").toLowerCase();
      if (account?.refresh_token && email) await storeRefreshToken(email, account.refresh_token).catch(() => {});
      return authConfig.callbacks.jwt(params);
    },
  },
});
