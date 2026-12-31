import { betterAuth } from "better-auth";
import type { Kysely } from "kysely";
import type { AuthSettings } from "#/config.ts";
import type { Database } from "#/db/schema.ts";
import type { SendEmail } from "#/email/email.ts";
import { accountExistsEmail, confirmEmail, resetPasswordEmail } from "#/email/templates.ts";
import type { BackgroundTasks } from "./background-tasks.ts";

export const AUTH_BASE_PATH = "/api/auth";
/** Where a confirmation link leads; that page sends a failed link on to `/sign-in` (design §2). */
export const AFTER_CONFIRM_PATH = "/username";
/** Where a reset link leads, with `?token=` when it still works and `?error=` when it doesn't. */
export const RESET_PASSWORD_PATH = "/reset-password";

const HOUR_SECONDS = 60 * 60;
const DAY_SECONDS = 24 * HOUR_SECONDS;
/** The most Chrome keeps a cookie. */
const SESSION_DAYS = 400;

export type AuthDependencies = {
  db: Kysely<Database>;
  settings: AuthSettings;
  sendEmail: SendEmail;
  background: BackgroundTasks;
};

export type Auth = ReturnType<typeof createAuth>;

// req: account.sign-up
// req: account.taken
// req: account.resend
// req: account.confirm
// req: account.sign-in
// req: account.session
// req: account.secrets
// req: account.forgot
// req: account.reset
/** Better Auth at `/api/auth/*`, on our own tables (design §2). */
export function createAuth({ db, settings, sendEmail, background }: AuthDependencies) {
  return betterAuth({
    baseURL: settings.publicUrl,
    basePath: AUTH_BASE_PATH,
    secret: settings.secret,
    database: { db, type: "sqlite" },
    telemetry: { enabled: false },
    user: {
      modelName: "users",
      additionalFields: { username: { type: "string", required: false, input: false } },
    },
    session: {
      modelName: "sessions",
      expiresIn: SESSION_DAYS * DAY_SECONDS,
      updateAge: DAY_SECONDS,
      cookieCache: { enabled: false },
    },
    account: { modelName: "accounts" },
    verification: { modelName: "verifications" },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      onExistingUserSignUp: async ({ user }) => {
        await sendEmail({ to: user.email, ...accountExistsEmail(settings.publicUrl) });
      },
      resetPasswordTokenExpiresIn: HOUR_SECONDS,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        await sendEmail({
          to: user.email,
          ...resetPasswordEmail(resetLink(settings.publicUrl, token)),
        });
      },
      onPasswordReset: async ({ user }) => {
        await db.updateTable("users").set({ emailVerified: 1 }).where("id", "=", user.id).execute();
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: false,
      autoSignInAfterVerification: true,
      expiresIn: HOUR_SECONDS,
      sendVerificationEmail: async ({ user, token }) => {
        await sendEmail({
          to: user.email,
          ...confirmEmail(confirmLink(settings.publicUrl, token)),
        });
      },
    },
    rateLimit: { enabled: false },
    advanced: { backgroundTasks: { handler: background.run } },
  });
}

// req: account.confirm
/** The token is the link's last part, so the link ends with it. */
export function confirmLink(publicUrl: string, token: string): string {
  const url = new URL(`${AUTH_BASE_PATH}/verify-email`, publicUrl);
  url.searchParams.set("callbackURL", AFTER_CONFIRM_PATH);
  url.searchParams.set("token", token);
  return url.href;
}

// req: account.reset
/** Built here rather than from the page's `redirectTo`, so the token only ever leads to this app. */
export function resetLink(publicUrl: string, token: string): string {
  const url = new URL(`${AUTH_BASE_PATH}/reset-password/${encodeURIComponent(token)}`, publicUrl);
  url.searchParams.set("callbackURL", RESET_PASSWORD_PATH);
  return url.href;
}
