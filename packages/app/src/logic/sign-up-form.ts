import { z } from "zod";
import { EmailSchema } from "./form.ts";
import { NewPasswordShape, withPasswordsMatching } from "./new-password.ts";

// req: account.sign-up
export const SignUpFormSchema = withPasswordsMatching(
  z.strictObject({ email: EmailSchema, ...NewPasswordShape }),
);

export type SignUpFields = z.input<typeof SignUpFormSchema>;
export type SignUp = z.output<typeof SignUpFormSchema>;
