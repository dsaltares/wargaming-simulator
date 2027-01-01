export const GOOGLE_FAILED_MESSAGE = "Google sign-in didn't work. Try again.";
export const CONNECT_FAILED_MESSAGE = "Connecting Google didn't work. Try again.";
export const OTHER_ADDRESS_MESSAGE = "That Google account has a different email address";
export const TAKEN_MESSAGE = "That Google account is connected to another account";

const CANCELLED_AT_GOOGLE = "access_denied";
const ERROR_PARAMS = ["error", "error_description"];

const ACCOUNT_MESSAGES = new Map([
  ["email_does_not_match", OTHER_ADDRESS_MESSAGE],
  ["account_already_linked_to_different_user", TAKEN_MESSAGE],
]);

// req: account.google-failed
/** What `/sign-in` says for the `error` Google's sign-in came back with; cancelling says nothing. */
export function signInGoogleMessage(search: string): string | null {
  const error = new URLSearchParams(search).get("error");
  return error === null || error === CANCELLED_AT_GOOGLE ? null : GOOGLE_FAILED_MESSAGE;
}

// req: account.google-connect
/** What `/account` says for the `error` connecting Google came back with; cancelling says nothing. */
export function accountGoogleMessage(search: string): string | null {
  const error = new URLSearchParams(search).get("error");
  if (error === null || error === CANCELLED_AT_GOOGLE) {
    return null;
  }
  return ACCOUNT_MESSAGES.get(error) ?? CONNECT_FAILED_MESSAGE;
}

// req: account.google-failed
/** The query without Google's `error` and `error_description`, so a reload doesn't say it again. */
export function withoutGoogleError(search: string): string {
  const params = new URLSearchParams(search);
  for (const name of ERROR_PARAMS) {
    params.delete(name);
  }
  const rest = params.toString();
  return rest === "" ? "" : `?${rest}`;
}

// req: account.google-failed
export function hasGoogleError(search: string): boolean {
  const params = new URLSearchParams(search);
  return ERROR_PARAMS.some((name) => params.has(name));
}
