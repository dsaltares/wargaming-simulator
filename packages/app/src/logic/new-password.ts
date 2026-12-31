import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;
export const PASSWORDS_DIFFER_MESSAGE = "The passwords don't match";

// req: account.sign-up
export const PasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`)
  .max(MAX_PASSWORD_LENGTH, `Use at most ${MAX_PASSWORD_LENGTH} characters`);

/** The fields of a form that sets a password: the password, and the same again. */
export const NewPasswordShape = { password: PasswordSchema, repeatPassword: z.string() };

const NewPasswordValueSchema = z.object({ password: z.string(), repeatPassword: z.string() });
type NewPassword = z.output<typeof NewPasswordValueSchema>;

// req: account.sign-up
/** Adds "The passwords don't match" to a form with `NewPasswordShape`, even when its other fields are invalid. */
export function withPasswordsMatching<Schema extends z.ZodType<NewPassword>>(
  schema: Schema,
): Schema {
  return schema.refine((value) => value.password === value.repeatPassword, {
    message: PASSWORDS_DIFFER_MESSAGE,
    path: ["repeatPassword"],
    when: ({ value }) => NewPasswordValueSchema.safeParse(value).success,
  });
}
