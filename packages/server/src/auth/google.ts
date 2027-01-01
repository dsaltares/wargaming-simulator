import type { BetterAuthOptions } from "better-auth";
import type { GoogleSettings } from "#/config.ts";

export const GOOGLE_PROVIDER_ID = "google";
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

// req: account.google-stored
/** A Google row keeps its ID and none of Google's tokens or scopes. */
export function withoutGoogleTokens<Data extends AccountData>(data: Data): Data {
  return data.providerId === GOOGLE_PROVIDER_ID ? { ...data, ...NO_TOKENS } : data;
}

// req: account.google
// req: account.google-stored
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
    account: { updateAccountOnSignIn: false },
    databaseHooks: {
      account: {
        create: { before: async (account) => ({ data: withoutGoogleTokens(account) }) },
        update: { before: async (account) => ({ data: withoutGoogleTokens(account) }) },
      },
    },
    disabledPaths: ["/unlink-account"],
    onAPIError: { errorURL: GOOGLE_FAILED_PATH },
  } satisfies BetterAuthOptions;
}
