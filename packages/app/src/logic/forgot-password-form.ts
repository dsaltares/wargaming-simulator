import { z } from "zod";
import { EmailSchema } from "./form.ts";

export const LINK_SENT_MESSAGE =
  "If that address has an account, a link is on its way. It works once, for 1 hour.";

// req: account.forgot
export const ForgotPasswordFormSchema = z.strictObject({ email: EmailSchema });

export type ForgotPasswordFields = z.input<typeof ForgotPasswordFormSchema>;
