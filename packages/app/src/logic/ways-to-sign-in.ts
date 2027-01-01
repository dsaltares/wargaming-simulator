import { type RequestFailure, requestFailureMessage } from "./form.ts";

export const CHANGE_PASSWORD = "Change password";
export const SET_PASSWORD = "Set a password";
export const SET_PASSWORD_FIRST = "Set a password first";

export type SignInMethods = { password: boolean; google: boolean };

/** What the account page's Google button does, if it shows at all. */
export type GoogleAction = "connect" | "disconnect" | "disconnect-disabled" | null;

export type WaysToSignIn = { passwordLink: string | null; google: GoogleAction };

export type WaysToSignInAnswers = {
  /** Whether the server offers Google sign-in; undefined until it says. */
  offersGoogle: boolean | undefined;
  /** The account's ways in; undefined until the server says. */
  methods: SignInMethods | undefined;
  /** Whether asking for `methods` failed. */
  methodsFailed: boolean;
};

// req: account.page
function passwordLinkOf({ methods, methodsFailed }: WaysToSignInAnswers): string | null {
  if (methods === undefined) {
    return methodsFailed ? CHANGE_PASSWORD : null;
  }
  return methods.password ? CHANGE_PASSWORD : SET_PASSWORD;
}

// req: account.google-connect
// req: account.google-disconnect
// req: server.google
function googleActionOf({ offersGoogle, methods }: WaysToSignInAnswers): GoogleAction {
  if (offersGoogle !== true || methods === undefined) {
    return null;
  }
  if (!methods.google) {
    return "connect";
  }
  return methods.password ? "disconnect" : "disconnect-disabled";
}

// req: account.page
/** The password link and Google button of the account page's "Ways to sign in", from the server's answers so far. */
export function waysToSignIn(answers: WaysToSignInAnswers): WaysToSignIn {
  return { passwordLink: passwordLinkOf(answers), google: googleActionOf(answers) };
}

// req: account.google-disconnect
export function disconnectFailureMessage(failure: RequestFailure): string {
  return failure.kind === "status" && failure.status === 400
    ? SET_PASSWORD_FIRST
    : requestFailureMessage(failure);
}
