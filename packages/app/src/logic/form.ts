import { z } from "zod";

export const TOO_MANY_MESSAGE = "Too many attempts. Try again later.";
export const UNREACHABLE_MESSAGE = "The server can't be reached. Try again in a moment.";
export const FAILED_MESSAGE = "Something went wrong. Try again.";

// req: account.sign-in
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter an email address"));

export type FieldErrors<Fields> = Partial<Record<keyof Fields & string, string>>;
export type FormResult<Fields, Value> = { errors: FieldErrors<Fields>; value: Value | null };

/** Why a request got no answer it could use: the server's status, or no answer at all. */
export type RequestFailure = { kind: "status"; status: number } | { kind: "unreachable" };

/** Checks `fields` with `schema`: the first message for each field, or the parsed value. */
export function readForm<Fields extends object, Value>(
  schema: z.ZodType<Value, Fields>,
  fields: Fields,
): FormResult<Fields, Value> {
  const result = schema.safeParse(fields);
  if (result.success) {
    return { errors: {}, value: result.data };
  }
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? "");
    errors[field] ??= issue.message;
  }
  return { errors: errors as FieldErrors<Fields>, value: null };
}

// req: account.google-limits
/** The message for a request the server refused or didn't answer: a sign-up, a resent email, a Google sign-in. */
export function requestFailureMessage(failure: RequestFailure): string {
  if (failure.kind === "unreachable") {
    return UNREACHABLE_MESSAGE;
  }
  return failure.status === 429 ? TOO_MANY_MESSAGE : FAILED_MESSAGE;
}
