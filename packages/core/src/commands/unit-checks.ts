import { z } from "zod";
import { closeOrderMisfit, unitStands } from "#/model/formation.ts";
import type { GameState } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import { unitMisfitAfterLeaving } from "#/model/leave-units.ts";
import { type Formation, FormationSchema, type Unit, UnitNameSchema } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.command-errors
/** `duplicate-id` for the first new ID already in the state or repeated among `ids`. */
export function repeatedId(state: GameState, ids: readonly EntityId[]): CommandResult | undefined {
  const seen = new Set([...state.stands, ...state.units].map(({ id }) => id));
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
