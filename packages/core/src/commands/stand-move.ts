import { z } from "zod";
import { PointSchema } from "../model/geometry.ts";
import { EntityIdSchema } from "../model/ids.ts";

// req: state.command-model
/** Move a stand: its ID and the requested centre position in mm (the player's intent, unclamped). */
export const StandMoveSchema = z.strictObject({
  type: z.literal("stand.move"),
  args: z.strictObject({ standId: EntityIdSchema, to: PointSchema }),
});
export type StandMove = z.infer<typeof StandMoveSchema>;
