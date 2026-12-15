import { z } from "zod";
import { Mm } from "./geometry.ts";

// One variant per base shape; round and oval are added later as new variants.
export const RectBaseSchema = z.strictObject({
  shape: z.literal("rect"),
  width: Mm.positive(), // along the stand's left-right axis
  depth: Mm.positive(), // along its facing
});
export const BaseSchema = z.discriminatedUnion("shape", [RectBaseSchema]);
export const FacingSchema = z.number().int().min(0).max(3599); // tenths of a degree, 0 north, 900 east
export type Base = z.infer<typeof BaseSchema>;
