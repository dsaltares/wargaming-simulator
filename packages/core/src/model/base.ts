import { z } from "zod";
import { Mm } from "./geometry.ts";

// req: state.bases
// `width` runs across the stand's front, `depth` from front to back.
export const RectBaseSchema = z.strictObject({
  shape: z.literal("rect"),
  width: Mm.positive(),
  depth: Mm.positive(),
});
export const RoundBaseSchema = z.strictObject({
  shape: z.literal("round"),
  diameter: Mm.positive(),
});
export const OvalBaseSchema = z.strictObject({
  shape: z.literal("oval"),
  width: Mm.positive(),
  depth: Mm.positive(),
});
export const BaseSchema = z.discriminatedUnion("shape", [
  RectBaseSchema,
  RoundBaseSchema,
  OvalBaseSchema,
]);
export const FacingSchema = z.number().int().min(0).max(3599); // tenths of a degree, 0 north, 900 east
export type Base = z.infer<typeof BaseSchema>;
