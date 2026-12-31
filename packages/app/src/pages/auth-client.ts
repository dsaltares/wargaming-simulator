import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const AUTH_BASE_PATH = "/api/auth";
/** How long a request may take before the page says the server can't be reached. */
export const REQUEST_TIMEOUT_MS = 10_000;

export type AuthClientOptions = {
  /** Tests answer with a fake API; the page uses the browser's `fetch`. */
  fetch?: typeof fetch;
  timeoutMs?: number;
};

// req: account.sign-in
// req: account.sign-out
/** Better Auth's React client; its `useSession` says who is signed in and renews the cookie. */
export function createAppAuthClient({
  fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
}: AuthClientOptions = {}) {
  return createAuthClient({
    basePath: AUTH_BASE_PATH,
    fetchOptions: {
      timeout: timeoutMs,
      ...(fetch === undefined ? {} : { customFetchImpl: fetch }),
    },
    plugins: [
      inferAdditionalFields({
        user: { username: { type: "string", required: false, input: false } },
      }),
    ],
  });
}

export type AppAuthClient = ReturnType<typeof createAppAuthClient>;
