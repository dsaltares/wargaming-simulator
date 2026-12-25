import type { GameState } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import type { Unit } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.rename-unit, token.set-token
/** Changes one unit, or `unit-not-found`. */
export function changeUnit(
  state: GameState,
  unitId: EntityId,
  change: (unit: Unit) => Unit,
): CommandResult {
  if (!state.units.some(({ id }) => id === unitId)) {
    return commandError("unit-not-found", `No unit with ID ${unitId}`);
  }
  const units = state.units.map((unit) => (unit.id === unitId ? change(unit) : unit));
  return { ok: true, state: { ...state, units } };
}
