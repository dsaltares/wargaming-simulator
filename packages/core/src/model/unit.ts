import { z } from "zod";
import { EntityIdSchema } from "./ids.ts";
import { UnitTokensSchema } from "./tokens.ts";

// req: state.unit-shape
export const UnitNameSchema = z
  .string()
  .min(1)
  .max(40)
  .refine((name) => name.trim() === name, "A name can't start or end with whitespace");

export const CloseOrderSchema = z.strictObject({
  type: z.literal("close-order"),
  files: z.number().int().min(1).max(100),
});

const CoherencyMm = z.number().int().min(1).max(3048);
export const SkirmishSchema = z
  .strictObject({ type: z.literal("skirmish"), chain: CoherencyMm, spread: CoherencyMm })
  .refine(({ chain, spread }) => spread >= chain, {
    path: ["spread"],
    message: "Spread must be at least the chain distance",
  });

export const FormationSchema = z.discriminatedUnion("type", [CloseOrderSchema, SkirmishSchema]);

export const UnitSchema = z.strictObject({
  id: EntityIdSchema,
  name: UnitNameSchema,
  formation: FormationSchema,
  standIds: z.array(EntityIdSchema).min(1), // in the unit's order
  tokens: UnitTokensSchema.optional(), // req: token.unit-tokens
});
export type Formation = z.infer<typeof FormationSchema>;
export type Unit = z.infer<typeof UnitSchema>;
