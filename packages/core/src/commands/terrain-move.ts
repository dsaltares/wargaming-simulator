import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { PointSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import type { CommandResult } from "./command-result.ts";
import { movedByOffset } from "./offset-move.ts";
import { checkTerrainList } from "./terrain-checks.ts";

// req: state.command-model
/** Move terrain pieces together: their IDs and the requested offset in mm (unclamped). */
export const TerrainMoveSchema = z.strictObject({
  type: z.literal("terrain.move"),
  args: z.strictObject({ terrainIds: z.array(EntityIdSchema), by: PointSchema }),
});
export type TerrainMove = z.infer<typeof TerrainMoveSchema>;

// req: terrain.move
/** Moves every listed piece by `args.by`, each axis cut toward 0 to keep them on the table. */
export function apply(state: GameState, args: TerrainMove["args"]): CommandResult {
  const invalid = checkTerrainList(state, args.terrainIds);
  if (invalid !== undefined) {
    return invalid;
  }
  const result = movedByOffset({
    table: state.table,
    items: state.terrain,
    ids: args.terrainIds,
    by: args.by,
  });
  return "invalid" in result
    ? result.invalid
    : { ok: true, state: { ...state, terrain: result.moved } };
}
