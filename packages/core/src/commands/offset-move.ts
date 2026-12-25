import { z } from "zod";
import type { Table } from "#/model/game-state.ts";
import { type Point, PointSchema } from "#/model/geometry.ts";
import type { EntityId } from "#/model/ids.ts";
import { clampTableOffset } from "#/model/table-offset.ts";
import { type CommandResult, commandError } from "./command-result.ts";

type Placed = { id: EntityId; position: Point };

type OffsetMove<Item> = {
  table: Table;
  items: readonly Item[];
  ids: readonly EntityId[];
  by: Point;
};

// req: terrain.move, loose.move
/** Moves the listed items by the offset, each axis cut toward 0 to keep them on the table. */
export function movedByOffset<Item extends Placed>(
  move: OffsetMove<Item>,
): { moved: Item[] } | { invalid: CommandResult } {
  // req: state.command-errors
  // A command built in code may carry NaN, Infinity or fractions (state.integers).
  const by = PointSchema.safeParse(move.by);
  if (!by.success) {
    return {
      invalid: commandError(
        "invalid-position",
        `Offset must be whole millimetres: ${z.prettifyError(by.error)}`,
      ),
    };
  }
  const listed = new Set(move.ids);
  const moving = move.items.filter(({ id }) => listed.has(id)).map(({ position }) => position);
  const { x, y } = clampTableOffset(move.table, moving, by.data);
  return {
    moved: move.items.map((item) =>
      listed.has(item.id)
        ? { ...item, position: { x: item.position.x + x, y: item.position.y + y } }
        : item,
    ),
  };
}
