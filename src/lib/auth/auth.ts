import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP } from "better-auth/plugins";
import { db } from "@/db/client";
import { account, resolveNewUser, session, user, verification } from "@/features/users";
import { getMailSender } from "../messaging/mail";
import { signInEmail } from "./sign-in-email";
import { confirmPageUrl, SIGN_IN_NEXT_HEADER } from "./sign-in-confirm";
import { safeNextPath } from "./next-path";

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  // Members often go a week+ between visits; Better Auth's 7-day default signed them out each time.
  session: {
    expiresIn: 60 * 60 * 24 * 90,
    updateAge: 60 * 60 * 24,
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    },
  },
  plugins: [
    // A code, not only a link: an iPhone home-screen app keeps its own cookies, so a link opened in Safari can't sign it in.
    emailOTP({
      expiresIn: 10 * 60,
      sendVerificationOTP: async ({ email, otp, type }, ctx) => {
        if (type !== "sign-in" || !ctx) return;
        const next = safeNextPath(ctx.headers?.get(SIGN_IN_NEXT_HEADER));
        const url = confirmPageUrl(new URL(ctx.context.baseURL).origin, { email, code: otp, next });
        await getMailSender().send({ to: email, ...signInEmail(otp, url) });
      },
    }),
  ],
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "member", input: false },
      accessState: { type: "string", defaultValue: "pending", input: false },
      theme: { type: "string", defaultValue: "system", input: false },
      preferredPosition: { type: "string", required: false, input: false },
      otherPositions: { type: "string[]", defaultValue: [], input: false },
      playing: { type: "boolean", defaultValue: true, input: false },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (newUser) => {
          const { role, accessState } = resolveNewUser(newUser.email, adminEmails());
          return { data: { ...newUser, role, accessState } };
        },
      },
    },
  },
});
