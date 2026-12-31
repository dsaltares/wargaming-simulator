import {
  USERNAME_RULES_MESSAGE,
  USERNAME_TAKEN_MESSAGE,
  UsernameSchema,
} from "@wargaming/core/model/username.ts";
import { z } from "zod";
import {
  FAILED_MESSAGE,
  type RequestFailure,
  TOO_MANY_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "./form.ts";

// req: account.username-rules
export const UsernameFormSchema = z.strictObject({ username: UsernameSchema });

export type UsernameFields = z.input<typeof UsernameFormSchema>;

/** Where the server's refusal goes: next to the field, or as the form's own message. */
export type UsernameFailure = { field: string | undefined; form: string | null };

// req: account.username-rules
/** The message for a username the server refused, or a request it didn't answer. */
export function usernameFailure(failure: RequestFailure): UsernameFailure {
  if (failure.kind === "unreachable") {
    return { field: undefined, form: UNREACHABLE_MESSAGE };
  }
  switch (failure.status) {
    case 409:
      return { field: USERNAME_TAKEN_MESSAGE, form: null };
    case 400:
      return { field: USERNAME_RULES_MESSAGE, form: null };
    case 429:
      return { field: undefined, form: TOO_MANY_MESSAGE };
    default:
      return { field: undefined, form: FAILED_MESSAGE };
  }
}
