import { z } from "zod";
import { FacingSchema } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import { PointSchema } from "#/model/geometry.ts";
import { type TerrainPiece, TerrainPieceSchema } from "#/model/terrain.ts";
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
  const invalid = invalidPiece(piece);
  if (invalid !== undefined) {
    return invalid;
  }
  // req: terrain.on-table
  if (!onTable(state.table, piece.position)) {
    return commandError("off-table", "A terrain piece's position must lie on the table");
  }
  return { ok: true, state: { ...state, terrain: [...state.terrain, piece] } };
}

// req: state.command-errors
// A command built in code skips the schema (state.integers), so apply checks the piece.
function invalidPiece(piece: TerrainPiece): CommandResult | undefined {
  if (!PointSchema.safeParse(piece.position).success) {
    return commandError("invalid-position", "Position must be whole millimetres");
  }
  if (!FacingSchema.safeParse(piece.facing).success) {
    return commandError("invalid-facing", "Facing must be a whole number from 0 to 3599");
  }
  const parsed = TerrainPieceSchema.safeParse(piece);
  return parsed.success ? undefined : commandError("invalid-size", z.prettifyError(parsed.error));
}
