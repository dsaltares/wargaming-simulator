import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import {
  type AreaSize,
  AreaSizeSchema,
  type PathSize,
  PathSizeSchema,
  TerrainPieceSchema,
} from "#/model/terrain.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { findPiece, isFailure } from "./terrain-checks.ts";

// req: terrain.resize
/** A new area size, or a path's new width (its points are kept). */
export const ResizeSchema = z.discriminatedUnion("type", [
  AreaSizeSchema,
  z.strictObject({ type: z.literal("path"), width: PathSizeSchema.shape.width }),
]);
export type Resize = z.infer<typeof ResizeSchema>;

// req: state.command-model
/** Resize a terrain piece: its ID and its new size. */
export const TerrainResizeSchema = z.strictObject({
  type: z.literal("terrain.resize"),
  args: z.strictObject({ terrainId: EntityIdSchema, size: ResizeSchema }),
});
export type TerrainResize = z.infer<typeof TerrainResizeSchema>;

// req: terrain.resize
/** Replaces an area's size, or a path's width; models can't be resized. */
export function apply(state: GameState, args: TerrainResize["args"]): CommandResult {
  const piece = findPiece(state, args.terrainId);
  if (isFailure(piece)) {
    return piece;
  }
  if (piece.size.type === "model") {
    return commandError("not-resizable", `A ${piece.kind} has a fixed size`);
  }
  const size = newSize(piece.size, args.size);
  if (size === undefined) {
    return commandError("invalid-size", `A ${piece.kind} needs a size of type ${piece.size.type}`);
  }
  const resized = TerrainPieceSchema.safeParse({ ...piece, size });
  if (!resized.success) {
    return commandError("invalid-size", z.prettifyError(resized.error));
  }
  return {
    ok: true,
    state: {
      ...state,
      terrain: state.terrain.map((other) => (other === piece ? resized.data : other)),
    },
  };
}

function newSize(current: AreaSize | PathSize, size: Resize): AreaSize | PathSize | undefined {
  if (size.type === "area") {
    return current.type === "area" ? size : undefined;
  }
  return current.type === "path" ? { ...current, width: size.width } : undefined;
}
