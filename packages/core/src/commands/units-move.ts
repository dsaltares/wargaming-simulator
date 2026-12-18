import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { type Point, PositionSchema, TurnSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import {
  type GroupTurn,
  moveGroup,
  moveGroupFrom,
  turnedGroup,
  withGroupMoved,
  withStandsReplaced,
} from "#/model/placement.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.unit-commands
// req: state.move-turn
/**
 * Move units as one group: the IDs of every unit, the requested offset in mm (unclamped) and an
 * optional turn about a point, made first.
 */
export const UnitsMoveSchema = z.strictObject({
  type: z.literal("units.move"),
  args: z.strictObject({
    unitIds: z.array(EntityIdSchema),
    by: PositionSchema,
    turn: z.strictObject({ about: PositionSchema, by: TurnSchema }).optional(),
  }),
});
export type UnitsMove = z.infer<typeof UnitsMoveSchema>;

// req: state.move-units
// req: state.move-turn
/** Moves every stand of every listed unit by `args.by`, as `stands.move` moves a group. */
export function apply(state: GameState, args: UnitsMove["args"]): CommandResult {
  const error = argsError(state, args);
  if (error !== undefined) {
    return error;
  }
  const members = state.units
    .filter(({ id }) => args.unitIds.includes(id))
    .flatMap(({ standIds }) => standIds);
  if (args.turn === undefined) {
    return { ok: true, state: withGroupMoved(state, members, moveGroup(state, members, args.by)) };
  }
  return { ok: true, state: turnedThenMoved(state, args.unitIds, args.turn, args.by) };
}

// req: state.move-turn
function turnedThenMoved(
  state: GameState,
  unitIds: readonly string[],
  turn: GroupTurn,
  by: Point,
): GameState {
  const turned = turnedGroup(state, unitIds, turn);
  const delta = moveGroupFrom(state, turned, by);
  if (delta === null) {
    return state;
  }
  const moved = withStandsReplaced(state, turned);
  return withGroupMoved(
    moved,
    turned.map(({ id }) => id),
    delta,
  );
}

// req: state.move-turn-errors
function argsError(state: GameState, args: UnitsMove["args"]): CommandResult | undefined {
  if (args.unitIds.length === 0 || new Set(args.unitIds).size !== args.unitIds.length) {
    return commandError("invalid-unit-list", "List each unit to move once, and at least one");
  }
  const missing = args.unitIds.find((id) => !state.units.some((unit) => unit.id === id));
  if (missing !== undefined) {
    return commandError("unit-not-found", `No unit with ID ${missing}`);
  }
  // A command built in code may carry NaN, Infinity or fractions (state.integers).
  const by = PositionSchema.safeParse(args.by);
  if (!by.success) {
    return commandError(
      "invalid-position",
      `Offset must be a multiple of 0.1 mm: ${z.prettifyError(by.error)}`,
    );
  }
  return args.turn === undefined ? undefined : turnError(args.turn);
}

// req: state.move-turn-errors
function turnError(turn: GroupTurn): CommandResult | undefined {
  if (!TurnSchema.safeParse(turn.by).success) {
    return commandError("invalid-turn", "Turn must be a whole number from -1800 to 1800");
  }
  if (!PositionSchema.safeParse(turn.about).success) {
    return commandError("invalid-position", "Turn centre must be a multiple of 0.1 mm");
  }
  return undefined;
}
