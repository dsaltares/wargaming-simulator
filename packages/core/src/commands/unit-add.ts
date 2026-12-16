import { z } from "zod";
import { BaseSchema, FacingSchema } from "#/model/base.ts";
import { isOnTable } from "#/model/clamp.ts";
import { checkCloseOrder } from "#/model/formation.ts";
import { type GameState, type Stand, StandSchema } from "#/model/game-state.ts";
import { PointSchema } from "#/model/geometry.ts";
import { overlapsAnother } from "#/model/overlap.ts";
import { FormationSchema, type Unit, UnitNameSchema, UnitSchema } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.unit-commands
/** Add a unit: the whole unit and its stands, as in the game state. */
export const UnitAddSchema = z.strictObject({
  type: z.literal("unit.add"),
  args: z.strictObject({ unit: UnitSchema, stands: z.array(StandSchema) }),
});
export type UnitAdd = z.infer<typeof UnitAddSchema>;

// req: state.add-unit
/** Appends `args.stands` and `args.unit`, if they are valid, on the table and overlap nothing. */
export function apply(state: GameState, args: UnitAdd["args"]): CommandResult {
  const { unit, stands } = args;
  const invalid =
    mismatchedStands(unit, stands) ??
    repeatedId(state, unit, stands) ??
    invalidUnit(unit) ??
    firstDefined(stands, invalidStand) ??
    brokenCloseOrder(unit, stands) ??
    misplacedStands(state, unit, stands);
  if (invalid !== undefined) {
    return invalid;
  }
  return {
    ok: true,
    state: { ...state, stands: [...state.stands, ...stands], units: [...state.units, unit] },
  };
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
function repeatedId(
  state: GameState,
  unit: Unit,
  stands: readonly Stand[],
): CommandResult | undefined {
  const seen = new Set([...state.stands, ...state.units].map(({ id }) => id));
  for (const { id } of [unit, ...stands]) {
    if (seen.has(id)) {
      return commandError("duplicate-id", `The ID ${id} is already in use`);
    }
    seen.add(id);
  }
  return undefined;
}

// req: state.add-unit-errors
// A command built in code skips the schema (state.integers), so apply checks every field.
function invalidUnit(unit: Unit): CommandResult | undefined {
  const name = UnitNameSchema.safeParse(unit.name);
  if (!name.success) {
    return commandError(
      "invalid-name",
      `A name is 1 to 40 characters with no space at either end: ${z.prettifyError(name.error)}`,
    );
  }
  const formation = FormationSchema.safeParse(unit.formation);
  if (!formation.success) {
    return commandError("invalid-formation", z.prettifyError(formation.error));
  }
  return undefined;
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
  const position = PointSchema.safeParse(stand.position);
  if (!position.success) {
    return commandError(
      "invalid-position",
      `Position must be whole millimetres: ${z.prettifyError(position.error)}`,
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
  if (issue?.code === "mixed-bases") {
    return commandError("mixed-bases", "Every stand in close order must have the same base");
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

function firstDefined<T, R>(items: readonly T[], check: (item: T) => R | undefined): R | undefined {
  for (const item of items) {
    const result = check(item);
    if (result !== undefined) {
      return result;
    }
  }
  return undefined;
}
