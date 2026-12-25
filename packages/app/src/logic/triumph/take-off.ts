import type { GameState } from "@wargaming/core/model/game-state.ts";
import { seatOfUnit } from "@wargaming/core/model/players.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { armyOf } from "@wargaming/core/triumph/army.ts";
import type { ArmyTakeOff } from "@wargaming/core/triumph/army-take-off.ts";
import { selectedUnits } from "#/logic/player-menu.ts";
import type { Selection } from "#/logic/selection.ts";
import { deploymentShown } from "./deployment-text.ts";

export type TakeOffPlace = ArmyTakeOff["args"]["place"];

function troopsOf(state: GameState, unit: Unit): boolean[] {
  return unit.standIds.map((standId) =>
    state.stands.some(({ id, troop }) => id === standId && troop !== undefined),
  );
}

function hasTroops(state: GameState, unit: Unit): boolean {
  return troopsOf(state, unit).some(Boolean);
}

function hasListedArmy(state: GameState, unit: Unit): boolean {
  return armyOf(state, seatOfUnit(unit))?.list !== undefined;
}

function takeOffOf(units: readonly Unit[], place: TakeOffPlace): ArmyTakeOff {
  return { type: "army.take-off", args: { unitIds: units.map(({ id }) => id), place } };
}

// req: army.menu
/** Whether "Take off the table" is enabled: a unit selected, every selected stand a troop's, measure mode off. */
export function takeOffEnabled(
  selection: Selection,
  state: GameState,
  { measureOn }: { measureOn: boolean },
): boolean {
  const units = selectedUnits(selection, state);
  return (
    !measureOn && units.length > 0 && units.every((unit) => troopsOf(state, unit).every(Boolean))
  );
}

// req: army.menu
/** The one `army.take-off` of the selected units, in selection order; null with none selected. */
export function takeOffCommand(
  selection: Selection,
  state: GameState,
  place: TakeOffPlace,
): ArmyTakeOff | null {
  const units = selectedUnits(selection, state);
  return units.length === 0 ? null : takeOffOf(units, place);
}

// req: army.delete
/**
 * What Delete applies while the "Deployment" card shows: the selected units back to reserve, when one
 * of them has troops and a player whose army has a list; else null.
 */
export function deploymentTakeOff(selection: Selection, state: GameState): ArmyTakeOff | null {
  if (deploymentShown(state) === null) {
    return null;
  }
  const units = selectedUnits(selection, state);
  const listed = units.some((unit) => hasTroops(state, unit) && hasListedArmy(state, unit));
  return listed ? takeOffOf(units, "reserve") : null;
}
