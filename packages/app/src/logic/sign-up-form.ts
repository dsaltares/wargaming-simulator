import { z } from "zod";
import {
  EmailSchema,
  FAILED_MESSAGE,
  type RequestFailure,
  TOO_MANY_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "./form.ts";
import { NewPasswordShape, withPasswordsMatching } from "./new-password.ts";

// req: account.sign-up
export const SignUpFormSchema = withPasswordsMatching(
  z.strictObject({ email: EmailSchema, ...NewPasswordShape }),
);

export type SignUpFields = z.input<typeof SignUpFormSchema>;
export type SignUp = z.output<typeof SignUpFormSchema>;

/** The message for a sign-up, or a resent email, that the server refused or didn't answer. */
export function requestFailureMessage(failure: RequestFailure): string {
  if (failure.kind === "unreachable") {
    return UNREACHABLE_MESSAGE;
  }
  return failure.status === 429 ? TOO_MANY_MESSAGE : FAILED_MESSAGE;
}
