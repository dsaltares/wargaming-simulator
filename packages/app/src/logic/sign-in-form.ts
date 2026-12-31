import { z } from "zod";

export const MISMATCH_MESSAGE = "That email and password don't match an account";
export const TOO_MANY_MESSAGE = "Too many attempts. Try again later.";
export const UNREACHABLE_MESSAGE = "The server can't be reached. Try again in a moment.";
export const FAILED_MESSAGE = "Something went wrong. Try again.";

// req: account.sign-in
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter an email address"));

// req: account.sign-in
export const SignInFormSchema = z.strictObject({
  email: EmailSchema,
  password: z.string().min(1, "Enter your password"),
});

export type SignInFields = z.input<typeof SignInFormSchema>;
export type SignIn = z.output<typeof SignInFormSchema>;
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
