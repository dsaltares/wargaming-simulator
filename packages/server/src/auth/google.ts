import type { BetterAuthOptions } from "better-auth";
import type { GoogleSettings } from "#/config.ts";
import type { Auth } from "./auth.ts";

export const GOOGLE_PROVIDER_ID = "google";
const PASSWORD_PROVIDER_ID = "credential";
/** Where a Google sign-in goes when the one that started can't be found (design §4). */
export const GOOGLE_FAILED_PATH = "/sign-in?error=google_failed";

const NO_TOKENS = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
  scope: null,
};

type AccountData = { providerId?: string };
type Hooks = NonNullable<NonNullable<BetterAuthOptions["databaseHooks"]>["account"]>;
type HookContext = Parameters<NonNullable<NonNullable<Hooks["create"]>["before"]>>[1];
type ValidateUserInfo = NonNullable<NonNullable<BetterAuthOptions["user"]>["validateUserInfo"]>;

// req: account.google-stored
/** A Google row keeps its ID and none of Google's tokens or scopes. */
export function withoutGoogleTokens<Data extends AccountData>(data: Data): Data {
  return data.providerId === GOOGLE_PROVIDER_ID ? { ...data, ...NO_TOKENS } : data;
}

// req: account.google-failed
/** An address Google hasn't verified may sign in to the Google account it is connected to, and nothing else. */
export const refuseUnverifiedGoogle: ValidateUserInfo = ({ user, source }) => {
  const connecting = source.action === "create-user" || source.action === "link-account";
  if (
    connecting &&
    source.oauth?.providerId === GOOGLE_PROVIDER_ID &&
    user.emailVerified !== true
  ) {
    return { error: "email_not_verified" };
  }
  return undefined;
};

// req: account.google-unconfirmed
/**
 * Connecting Google to an account whose address was never confirmed removes the password whoever signed up
 * typed; Better Auth confirms the address after this. Without an endpoint's context it refuses to connect.
 */
async function removeUnconfirmedPassword(userId: string, context: HookContext): Promise<boolean> {
  if (context === null) {
    return false;
  }
  const { internalAdapter } = context.context;
  const user = await internalAdapter.findUserById(userId);
  if (user === null || user.emailVerified) {
    return true;
  }
  const accounts = await internalAdapter.findAccounts(userId);
  for (const account of accounts.filter((a) => a.providerId === PASSWORD_PROVIDER_ID)) {
    await internalAdapter.deleteAccount(account.id);
  }
  return true;
}

async function beforeCreate(account: AccountData & { userId: string }, context: HookContext) {
  if (account.providerId !== GOOGLE_PROVIDER_ID) {
    return { data: account };
  }
  if (!(await removeUnconfirmedPassword(account.userId, context))) {
    return false;
  }
  return { data: withoutGoogleTokens(account) };
}

// req: account.google
// req: account.google-stored
// req: account.google-match
// req: account.google-unconfirmed
// req: account.google-failed
/** What `createAuth` adds when Google is configured (design §1). */
export function googleOptions({ clientId, clientSecret }: GoogleSettings) {
  return {
    socialProviders: {
      google: {
        clientId,
        clientSecret,
        prompt: "select_account",
        disableIdTokenSignIn: true,
        mapProfileToUser: () => ({ name: "", image: undefined }),
      },
    },
    account: {
      updateAccountOnSignIn: false,
      accountLinking: { requireLocalEmailVerified: false },
    },
    user: { validateUserInfo: refuseUnverifiedGoogle },
    databaseHooks: {
      account: {
        create: { before: beforeCreate },
        update: { before: async (account) => ({ data: withoutGoogleTokens(account) }) },
      },
    },
    disabledPaths: ["/unlink-account"],
    onAPIError: { errorURL: GOOGLE_FAILED_PATH },
  } satisfies BetterAuthOptions;
}

// req: server.google
export function offersGoogle(auth: Auth): boolean {
  return auth.options.socialProviders?.google !== undefined;
}
