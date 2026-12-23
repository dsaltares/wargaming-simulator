import { z } from "zod";
import { FacingSchema } from "#/model/base.ts";
import type { GameState, Table } from "#/model/game-state.ts";
import { type PlanePoint, PointSchema } from "#/model/geometry.ts";
import type { EntityId } from "#/model/ids.ts";
import { type TerrainPiece, TerrainPieceSchema } from "#/model/terrain.ts";
import { type CommandResult, commandError } from "./command-result.ts";

type Failure = Extract<CommandResult, { ok: false }>;

// req: terrain.on-table
/** Whether the point lies on the table, edges included. */
export function onTable(table: Table, { x, y }: PlanePoint): boolean {
  return (
    x >= -table.width / 2 && x <= table.width / 2 && y >= -table.depth / 2 && y <= table.depth / 2
  );
}

/** The piece with the ID, or a `terrain-not-found` failure. */
export function findPiece(state: GameState, id: EntityId): TerrainPiece | Failure {
  const piece = state.terrain.find((other) => other.id === id);
  return (
    piece ?? {
      ok: false,
      error: { code: "terrain-not-found", message: `No terrain piece with ID ${id}` },
    }
  );
}

/** `invalid-terrain-list` for an empty list or a repeated ID, `terrain-not-found` for an unknown one. */
export function checkTerrainList(
  state: GameState,
  ids: readonly EntityId[],
): CommandResult | undefined {
  if (ids.length === 0 || new Set(ids).size !== ids.length) {
    return commandError("invalid-terrain-list", "List each terrain piece once, and at least one");
  }
  const missing = ids.find((id) => !state.terrain.some((piece) => piece.id === id));
  return missing === undefined
    ? undefined
    : commandError("terrain-not-found", `No terrain piece with ID ${missing}`);
}

export function isFailure(value: TerrainPiece | Failure): value is Failure {
  return "ok" in value;
}

// req: state.command-errors
// A command built in code skips the schema (state.integers), so apply checks the piece.
export function invalidPiece(piece: TerrainPiece): CommandResult | undefined {
  if (!PointSchema.safeParse(piece.position).success) {
    return commandError("invalid-position", "Position must be whole millimetres");
  }
  if (!FacingSchema.safeParse(piece.facing).success) {
    return commandError("invalid-facing", "Facing must be a whole number from 0 to 3599");
  }
  const parsed = TerrainPieceSchema.safeParse(piece);
  return parsed.success ? undefined : commandError("invalid-size", z.prettifyError(parsed.error));
}
