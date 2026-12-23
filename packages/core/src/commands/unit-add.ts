import { z } from "zod";
import { BaseSchema, FacingSchema } from "#/model/base.ts";
import { isOnTable } from "#/model/clamp.ts";
import { checkCloseOrder } from "#/model/formation.ts";
import { type GameState, type Stand, StandSchema } from "#/model/game-state.ts";
import { PositionSchema } from "#/model/geometry.ts";
import { overlapsAnother } from "#/model/overlap.ts";
import { playersOf, seatOfUnit } from "#/model/players.ts";
import { type Unit, UnitSchema } from "#/model/unit.ts";
import { isGeneral, withOnlyGeneral } from "#/triumph/generals.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import {
  BASE_MISFIT_MESSAGE,
  firstDefined,
  formationError,
  nameError,
  repeatedId,
} from "./unit-checks.ts";

// req: state.unit-commands
/** Add a unit: the whole unit and its stands, as in the game state. */
export const UnitAddArgsSchema = z.strictObject({ unit: UnitSchema, stands: z.array(StandSchema) });
export const UnitAddSchema = z.strictObject({
  type: z.literal("unit.add"),
  args: UnitAddArgsSchema,
});
export type UnitAdd = z.infer<typeof UnitAddSchema>;

// req: state.add-unit
/** Appends `args.stands` and `args.unit`, if they are valid, on the table and overlap nothing. */
export function apply(state: GameState, args: UnitAdd["args"]): CommandResult {
  const { unit, stands } = args;
  const invalid =
    mismatchedStands(unit, stands) ??
    repeatedId(
      state,
      [unit, ...stands].map(({ id }) => id),
    ) ??
    invalidUnit(unit) ??
    missingPlayer(state, unit) ??
    firstDefined(stands, invalidStand) ??
    brokenCloseOrder(unit, stands) ??
    misplacedStands(state, unit, stands);
  if (invalid !== undefined) {
    return invalid;
  }
  const added = { ...state, stands: [...state.stands, ...stands], units: [...state.units, unit] };
  return { ok: true, state: withNewGenerals(added, unit, stands) };
}

// req: troop.one-general
function withNewGenerals(state: GameState, unit: Unit, stands: readonly Stand[]): GameState {
  const seat = seatOfUnit(unit);
  return stands.filter(isGeneral).reduce((next, { id }) => withOnlyGeneral(next, seat, id), state);
}

// req: state.add-unit-errors
function mismatchedStands(unit: Unit, stands: readonly Stand[]): CommandResult | undefined {
  const { standIds } = unit;
  const matches =
    standIds.length > 0 &&
    standIds.length === stands.length &&
    stands.every(({ id }, index) => id === standIds[index]);
  return matches
    ? undefined
    : commandError("invalid-stand-list", "List exactly the unit's stands, in its order");
}

// req: state.add-unit-errors
// A command built in code skips the schema (state.integers), so apply checks every field.
function invalidUnit(unit: Unit): CommandResult | undefined {
  return nameError(unit.name) ?? formationError(unit.formation);
}

// req: player.add-units
function missingPlayer(state: GameState, unit: Unit): CommandResult | undefined {
  const seat = seatOfUnit(unit);
  return playersOf(state).some((player) => player.seat === seat)
    ? undefined
    : commandError("player-not-found", `No player has seat ${seat}`);
}

// req: state.add-unit-errors
function invalidStand(stand: Stand): CommandResult | undefined {
  const base = BaseSchema.safeParse(stand.base);
  if (!base.success) {
    return commandError(
      "invalid-base",
      `Base sizes must be whole millimetres above 0: ${z.prettifyError(base.error)}`,
    );
  }
  const position = PositionSchema.safeParse(stand.position);
  if (!position.success) {
    return commandError(
      "invalid-position",
      `Position must be a multiple of 0.1 mm: ${z.prettifyError(position.error)}`,
    );
  }
  if (!FacingSchema.safeParse(stand.facing).success) {
    return commandError("invalid-facing", `Facing must be an integer from 0 to 3599`);
  }
  return undefined;
}

// req: state.add-unit-errors
// req: state.close-order
function brokenCloseOrder(unit: Unit, stands: readonly Stand[]): CommandResult | undefined {
  const issue = checkCloseOrder(unit, stands);
  if (issue?.code === "base-misfit") {
    return commandError("base-misfit", BASE_MISFIT_MESSAGE);
  }
  if (issue?.code === "formation-mismatch") {
    return commandError(
      "formation-mismatch",
      `Stand ${issue.standId} is not at its slot's ${issue.field}`,
    );
  }
  return undefined;
}

// req: state.add-unit-errors
// req: state.overlap
function misplacedStands(
  state: GameState,
  unit: Unit,
  stands: readonly Stand[],
): CommandResult | undefined {
  const offTable = stands.find((stand) => !isOnTable(state.table, stand));
  if (offTable !== undefined) {
    const { x, y } = offTable.position;
    return commandError("off-table", `The base at (${x}, ${y}) would not lie on the table`);
  }
  const judgedAmongThemselves = unit.formation.type !== "close-order";
  const overlapping = stands.find(
    (stand, index) =>
      overlapsAnother(stand, state.stands, state) ||
      (judgedAmongThemselves && overlapsAnother(stand, stands.slice(0, index), state)),
  );
  if (overlapping !== undefined) {
    const { x, y } = overlapping.position;
    return commandError("stand-overlap", `The base at (${x}, ${y}) would overlap another stand`);
  }
  return undefined;
}
