import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { TerrainPieceSchema } from "#/model/terrain.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { onTable } from "./terrain-checks.ts";

// req: state.command-model
/** Add a terrain piece: the whole piece, its ID included. */
export const TerrainAddSchema = z.strictObject({
  type: z.literal("terrain.add"),
  args: z.strictObject({ piece: TerrainPieceSchema }),
});
export type TerrainAdd = z.infer<typeof TerrainAddSchema>;

// req: terrain.add
/** Appends the piece to `terrain` if its ID is new and its position is on the table. */
export function apply(state: GameState, { piece }: TerrainAdd["args"]): CommandResult {
  const ids = [...state.terrain, ...state.stands, ...state.units].map(({ id }) => id);
  if (ids.includes(piece.id)) {
    return commandError("duplicate-id", `The ID ${piece.id} is already in use`);
  }
  // req: terrain.on-table
  if (!onTable(state.table, piece.position)) {
    return commandError("off-table", "A terrain piece's position must lie on the table");
  }
  return { ok: true, state: { ...state, terrain: [...state.terrain, piece] } };
}
