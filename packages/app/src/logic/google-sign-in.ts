import { nextPathOf } from "./next-path.ts";
import { signInPathFor } from "./page-access.ts";

export type GoogleStart = { callbackURL: string; errorCallbackURL: string };

// req: account.google
// req: account.return
/** Where Google's sign-in comes back to: the page `next` names, or `/sign-in` with the same `next` when it fails. */
export function googleStartOf(next: string | null): GoogleStart {
  return {
    callbackURL: nextPathOf(next),
    errorCallbackURL: next === null ? "/sign-in" : signInPathFor(next),
  };
}

// req: account.google-connect
/** "Connect Google" comes back to `/account`, also when it fails. */
export const GOOGLE_CONNECT_START: GoogleStart = {
  callbackURL: "/account",
  errorCallbackURL: "/account",
};
