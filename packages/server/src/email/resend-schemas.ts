import { z } from "zod";

// req: email.send
export const ResendRequestSchema = z.strictObject({
  from: z.string(),
  to: z.array(z.string()),
  subject: z.string(),
  html: z.string(),
  text: z.string(),
});

// Resend's answers are its own format, so fields it adds later are allowed.
export const ResendSentSchema = z.object({ id: z.string() });
export const ResendErrorSchema = z.object({ name: z.string().optional(), message: z.string() });
