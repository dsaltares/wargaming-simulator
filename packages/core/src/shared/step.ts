import { z } from "zod";
import { UsernameSchema } from "#/model/username.ts";
import { ChangeSchema } from "./change.ts";
import { StateHashSchema } from "./state-hash.ts";

// req: online.order
export const StepSchema = z.strictObject({
  seq: z.number().int().positive(),
  change: ChangeSchema,
  by: UsernameSchema,
  hash: StateHashSchema,
});
export type Step = z.infer<typeof StepSchema>;
