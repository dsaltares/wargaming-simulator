import { z } from "zod";
import { FacingSchema } from "#/model/base.ts";
import { PositionSchema, TurnSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";

const PlaneNumber = z.number().finite();

const PlacedSchema = z.strictObject({
  id: EntityIdSchema,
  position: PositionSchema,
  facing: FacingSchema,
});

const PlacedTokenSchema = z.strictObject({ id: EntityIdSchema, position: PositionSchema });

const PreviewFeedbackSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("move"), standId: EntityIdSchema }),
  z.strictObject({
    type: z.literal("wheel"),
    pivot: z.strictObject({ x: PlaneNumber, y: PlaneNumber }),
    from: z.strictObject({ x: PlaneNumber, y: PlaneNumber }),
    radius: PlaneNumber.positive(),
    turn: TurnSchema,
  }),
  z.strictObject({ type: z.literal("name"), at: EntityIdSchema }),
]);

// req: live.drag
// req: live.feedback
/** Where a connection's drag draws its pieces, and what it shows beside them; empty lists are left out. */
export const PreviewSchema = z.strictObject({
  stands: z.array(PlacedSchema).min(1).optional(),
  terrain: z.array(PlacedSchema).min(1).optional(),
  looseTokens: z.array(PlacedTokenSchema).min(1).optional(),
  feedback: PreviewFeedbackSchema.optional(),
});
export type Preview = z.infer<typeof PreviewSchema>;
export type PreviewFeedback = z.infer<typeof PreviewFeedbackSchema>;
