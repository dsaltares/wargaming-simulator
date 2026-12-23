import { z } from "zod";
import { type GameState, idsInUse } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import { type TerrainPiece, TerrainPieceSchema } from "#/model/terrain.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { invalidPiece, onTable } from "./terrain-checks.ts";

// req: state.command-model
// req: terrain.set
export const TerrainSetSchema = z.strictObject({
  type: z.literal("terrain.set"),
  args: z.strictObject({ pieces: z.array(TerrainPieceSchema) }),
});
export type TerrainSet = z.infer<typeof TerrainSetSchema>;

// req: terrain.set
/** Replaces the whole terrain list; the new pieces may reuse the IDs of the ones they replace. */
export function apply(state: GameState, { pieces }: TerrainSet["args"]): CommandResult {
  const clash = clashingId(state, pieces);
  if (clash !== undefined) {
    return commandError("duplicate-id", `The ID ${clash} is already in use`);
  }
  for (const piece of pieces) {
    const invalid = invalidPiece(piece);
    if (invalid !== undefined) {
      return invalid;
    }
  }
  // req: terrain.on-table
  if (!pieces.every(({ position }) => onTable(state.table, position))) {
    return commandError("off-table", "A terrain piece's position must lie on the table");
  }
  return { ok: true, state: { ...state, terrain: pieces } };
}

// req: state.ids
function clashingId(state: GameState, pieces: readonly TerrainPiece[]): EntityId | undefined {
  const seen = new Set(idsInUse({ ...state, terrain: [] }));
  return pieces.find(({ id }) => {
    const taken = seen.has(id);
    seen.add(id);
    return taken;
  })?.id;
}
