import { z } from "zod";
import {
  EmailSchema,
  FAILED_MESSAGE,
  type RequestFailure,
  TOO_MANY_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "./form.ts";

export const MISMATCH_MESSAGE = "That email and password don't match an account";

// req: account.sign-in
export const SignInFormSchema = z.strictObject({
  email: EmailSchema,
  password: z.string().min(1, "Enter your password"),
});

export type SignInFields = z.input<typeof SignInFormSchema>;
export type SignIn = z.output<typeof SignInFormSchema>;

// req: account.sign-in
/** The sign-in form's message for a refused or unanswered request. */
export function signInFailureMessage(failure: RequestFailure): string {
  if (failure.kind === "unreachable") {
    return UNREACHABLE_MESSAGE;
  }
  if (failure.status === 401) {
    return MISMATCH_MESSAGE;
  }
  if (failure.status === 429) {
    return TOO_MANY_MESSAGE;
  }
  return FAILED_MESSAGE;
}

// req: account.sign-in
/** The right password for an address not yet confirmed: the server refuses it with 403. */
export function isUnconfirmed(failure: RequestFailure | "busy"): boolean {
  return failure !== "busy" && failure.kind === "status" && failure.status === 403;
}

export const PASSWORD_CHANGED_NOTICE = "password-changed";
export const LINK_FAILED_NOTICE = "link-failed";

// req: account.confirm
const NOTICES = new Map([
  [PASSWORD_CHANGED_NOTICE, "Your password was changed"],
  [LINK_FAILED_NOTICE, "That link doesn't work any more. Sign in to get a new one."],
]);

// req: account.reset
/** What `/sign-in?notice=…` says above the form; an unknown notice says nothing. */
export function signInNoticeOf(notice: string | null): string | null {
  return notice === null ? null : (NOTICES.get(notice) ?? null);
}
