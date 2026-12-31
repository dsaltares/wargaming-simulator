import { z } from "zod";
import {
  FAILED_MESSAGE,
  type RequestFailure,
  TOO_MANY_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "./form.ts";
import { NewPasswordShape, withPasswordsMatching } from "./new-password.ts";

export const LINK_EXPIRED_MESSAGE = "That link doesn't work any more";

// req: account.reset
export const ResetPasswordFormSchema = withPasswordsMatching(z.strictObject(NewPasswordShape));

export type ResetPasswordFields = z.input<typeof ResetPasswordFormSchema>;

/** What a reset request came to: the password set, a link that no longer works, or a message. */
export type ResetOutcome =
  { kind: "set" } | { kind: "link-expired" } | { kind: "message"; message: string };

// req: account.reset
/** The server answers 400 to a used, expired, altered or missing token. */
export function resetOutcomeOf(failure: RequestFailure | null): ResetOutcome {
  if (failure === null) {
    return { kind: "set" };
  }
  if (failure.kind === "unreachable") {
    return { kind: "message", message: UNREACHABLE_MESSAGE };
  }
  if (failure.status === 400) {
    return { kind: "link-expired" };
  }
  return { kind: "message", message: failure.status === 429 ? TOO_MANY_MESSAGE : FAILED_MESSAGE };
}

// req: account.reset
/** The token of a link that still works; `null` when the server said it doesn't, or there is none. */
export function resetTokenOf(search: URLSearchParams): string | null {
  const token = search.get("token");
  return search.has("error") || token === null || token === "" ? null : token;
}
