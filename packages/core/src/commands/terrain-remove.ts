import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import type { CommandResult } from "./command-result.ts";
import { checkTerrainList } from "./terrain-checks.ts";

// req: state.command-model
/** Remove terrain pieces: the IDs of every piece to remove. */
export const TerrainRemoveSchema = z.strictObject({
  type: z.literal("terrain.remove"),
  args: z.strictObject({ terrainIds: z.array(EntityIdSchema) }),
});
export type TerrainRemove = z.infer<typeof TerrainRemoveSchema>;

// req: terrain.remove
/** Removes every listed piece, keeping the others in order; on any error removes nothing. */
export function apply(state: GameState, args: TerrainRemove["args"]): CommandResult {
  const invalid = checkTerrainList(state, args.terrainIds);
  if (invalid !== undefined) {
    return invalid;
  }
  const listed = new Set(args.terrainIds);
  return {
    ok: true,
    state: { ...state, terrain: state.terrain.filter(({ id }) => !listed.has(id)) },
  };
}
