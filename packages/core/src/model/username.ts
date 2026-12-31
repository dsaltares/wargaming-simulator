import { z } from "zod";

export const USERNAME_RULES_MESSAGE = "Use 3 to 20 letters, digits, _ or -";
export const USERNAME_TAKEN_MESSAGE = "That username is taken";
export const WRONG_USERNAME_MESSAGE = "That isn't your username";

// req: account.username-rules
/** A username as typed: its case is kept, but the server treats two that differ only in case as one. */
export const UsernameSchema = z.string().regex(/^[A-Za-z0-9_-]{3,20}$/, USERNAME_RULES_MESSAGE);

export type Username = z.output<typeof UsernameSchema>;
