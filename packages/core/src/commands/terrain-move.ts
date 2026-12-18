import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { PointSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { clampTableOffset } from "#/model/table-offset.ts";
import { type CommandResult, commandError } from "./command-result.ts";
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
  // req: state.command-errors
  // A command built in code may carry NaN, Infinity or fractions (state.integers).
  const by = PointSchema.safeParse(args.by);
  if (!by.success) {
    return commandError(
      "invalid-position",
      `Offset must be whole millimetres: ${z.prettifyError(by.error)}`,
    );
  }
  const listed = new Set(args.terrainIds);
  const moving = state.terrain.filter(({ id }) => listed.has(id));
  const { x, y } = clampTableOffset(
    state.table,
    moving.map(({ position }) => position),
    by.data,
  );
  const terrain = state.terrain.map((piece) =>
    listed.has(piece.id)
      ? { ...piece, position: { x: piece.position.x + x, y: piece.position.y + y } }
      : piece,
  );
  return { ok: true, state: { ...state, terrain } };
}
