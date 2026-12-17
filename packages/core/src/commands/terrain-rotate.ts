import { z } from "zod";
import { FacingSchema } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { findPiece, isFailure } from "./terrain-checks.ts";

// req: state.command-model
/** Turn a terrain piece: its ID and its new facing in tenths of a degree. */
export const TerrainRotateSchema = z.strictObject({
  type: z.literal("terrain.rotate"),
  args: z.strictObject({ terrainId: EntityIdSchema, facing: FacingSchema }),
});
export type TerrainRotate = z.infer<typeof TerrainRotateSchema>;

// req: terrain.rotate
/** Sets the piece's facing; its position doesn't change. */
export function apply(state: GameState, args: TerrainRotate["args"]): CommandResult {
  // req: state.command-errors
  // A command built in code may carry fractions or out-of-range facings (state.integers).
  if (!FacingSchema.safeParse(args.facing).success) {
    return commandError("invalid-facing", "Facing must be a whole number from 0 to 3599");
  }
  const piece = findPiece(state, args.terrainId);
  if (isFailure(piece)) {
    return piece;
  }
  const turned = { ...piece, facing: args.facing };
  return {
    ok: true,
    state: { ...state, terrain: state.terrain.map((other) => (other === piece ? turned : other)) },
  };
}
