import { z } from "zod";
import { closeOrderMisfit, unitFacing, unitStands } from "#/model/formation.ts";
import { type GameState, idsInUse } from "#/model/game-state.ts";
import { TurnSchema } from "#/model/geometry.ts";
import type { EntityId } from "#/model/ids.ts";
import { unitMisfitAfterLeaving } from "#/model/leave-units.ts";
import { type Formation, FormationSchema, type Unit, UnitNameSchema } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.command-errors
// req: loose.unique-ids
/** `duplicate-id` for the first new ID already in the state or repeated among `ids`. */
export function repeatedId(state: GameState, ids: readonly EntityId[]): CommandResult | undefined {
  const seen = new Set(idsInUse(state));
  for (const id of ids) {
    if (seen.has(id)) {
      return commandError("duplicate-id", `The ID ${id} is already in use`);
    }
    seen.add(id);
  }
  return undefined;
}

// req: state.unit-shape
// A command built in code skips the schema (state.integers), so apply checks the name.
export function nameError(name: string): CommandResult | undefined {
  const parsed = UnitNameSchema.safeParse(name);
  return parsed.success
    ? undefined
    : commandError(
        "invalid-name",
        `A name is 1 to 40 characters with no space at either end: ${z.prettifyError(parsed.error)}`,
      );
}

// req: state.unit-shape
// A command built in code skips the schema (state.integers), so apply checks the formation.
export function formationError(formation: Formation): CommandResult | undefined {
  const parsed = FormationSchema.safeParse(formation);
  return parsed.success
    ? undefined
    : commandError("invalid-formation", z.prettifyError(parsed.error));
}

export const BASE_MISFIT_MESSAGE =
  "Close order needs bases that fill one slot or a whole block of slots, within the files";

// req: state.group-errors
// req: state.set-formation
export function baseMisfit(state: GameState, unit: Unit): CommandResult | undefined {
  return unit.formation.type === "close-order" &&
    closeOrderMisfit(unitStands(unit, state.stands), unit.formation.files)
    ? commandError("base-misfit", BASE_MISFIT_MESSAGE)
    : undefined;
}

// req: state.slot-span
/** `base-misfit` if a close-order unit the stands leave would no longer fit its slots. */
export function leavingMisfit(
  state: GameState,
  leaving: ReadonlySet<EntityId>,
): CommandResult | undefined {
  return unitMisfitAfterLeaving(state, leaving) === undefined
    ? undefined
    : commandError("base-misfit", BASE_MISFIT_MESSAGE);
}

export function firstDefined<T, R>(
  items: readonly T[],
  check: (item: T) => R | undefined,
): R | undefined {
  for (const item of items) {
    const result = check(item);
    if (result !== undefined) {
      return result;
    }
  }
  return undefined;
}

// req: state.wheel-errors
// req: state.turn-units-errors
/** Why a group of units can't turn together, or `undefined` if it can. */
export function unitGroupError(
  state: GameState,
  unitIds: readonly EntityId[],
  turn: number,
): CommandResult | undefined {
  if (unitIds.length === 0 || new Set(unitIds).size !== unitIds.length) {
    return commandError("invalid-unit-list", "List each unit to turn once, and at least one");
  }
  const listed = new Set(unitIds);
  const units = state.units.filter(({ id }) => listed.has(id));
  const missing = unitIds.find((id) => !units.some((unit) => unit.id === id));
  if (missing !== undefined) {
    return commandError("unit-not-found", `No unit with ID ${missing}`);
  }
  // A command built in code may carry fractions or out-of-range turns (state.integers).
  if (!TurnSchema.safeParse(turn).success) {
    return commandError("invalid-turn", "Turn must be a whole number from -1800 to 1800");
  }
  const facings = new Set(units.map((unit) => unitFacing(unit, state.stands)));
  return facings.size > 1
    ? commandError("facings-differ", "The units to turn must all face the same way")
    : undefined;
}
