import { z } from "zod";
import type { GameState, Table } from "#/model/game-state.ts";
import { type Point, PointSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import type { TerrainPiece } from "#/model/terrain.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { checkTerrainList } from "./terrain-checks.ts";

// req: state.command-model
/** Move terrain pieces together: their IDs and the requested offset in mm (unclamped). */
export const TerrainMoveSchema = z.strictObject({
  type: z.literal("terrain.move"),
  args: z.strictObject({ terrainIds: z.array(EntityIdSchema), by: PointSchema }),
});
export type TerrainMove = z.infer<typeof TerrainMoveSchema>;

export type OffsetRange = { minX: number; maxX: number; minY: number; maxY: number };

// req: terrain.move
/** The whole-millimetre offsets, per axis, that keep every piece's position on the table. */
export function terrainMoveRange(table: Table, pieces: readonly TerrainPiece[]): OffsetRange {
  const xs = pieces.map(({ position }) => position.x);
  const ys = pieces.map(({ position }) => position.y);
  return {
    minX: Math.ceil(-table.width / 2 - Math.min(...xs)),
    maxX: Math.floor(table.width / 2 - Math.max(...xs)),
    minY: Math.ceil(-table.depth / 2 - Math.min(...ys)),
    maxY: Math.floor(table.depth / 2 - Math.max(...ys)),
  };
}

// req: terrain.move
/** `by` with each axis cut into the pieces' move range. */
export function clampTerrainOffset(
  table: Table,
  pieces: readonly TerrainPiece[],
  by: Point,
): Point {
  const range = terrainMoveRange(table, pieces);
  return {
    x: Math.min(Math.max(by.x, range.minX), range.maxX),
    y: Math.min(Math.max(by.y, range.minY), range.maxY),
  };
}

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
  const { x, y } = clampTerrainOffset(state.table, moving, by.data);
  const terrain = state.terrain.map((piece) =>
    listed.has(piece.id)
      ? { ...piece, position: { x: piece.position.x + x, y: piece.position.y + y } }
      : piece,
  );
  return { ok: true, state: { ...state, terrain } };
}
