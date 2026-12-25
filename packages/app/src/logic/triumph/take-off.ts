import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { seatOfUnit } from "@wargaming/core/model/players.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { armyOf } from "@wargaming/core/triumph/army.ts";
import type { ArmyTakeOff } from "@wargaming/core/triumph/army-take-off.ts";
import { selectedUnits } from "#/logic/player-menu.ts";
import type { Selection } from "#/logic/selection.ts";
import { deploymentShown } from "./deployment-text.ts";

export type TakeOffPlace = ArmyTakeOff["args"]["place"];

// Constant lists, so that a hook reading them gets the same snapshot until the places change.
const NO_PLACES: readonly TakeOffPlace[] = [];
const LOST_ONLY: readonly TakeOffPlace[] = ["lost"];
const ALL_PLACES: readonly TakeOffPlace[] = ["lost", "reserve", "aside"];

function standsOf(state: GameState, unit: Unit): (Stand | undefined)[] {
  return unit.standIds.map((standId) => state.stands.find(({ id }) => id === standId));
}

const isTroop = (stand: Stand | undefined): boolean => stand?.troop !== undefined;
const isCamp = (stand: Stand | undefined): boolean => stand?.camp !== undefined;

function hasTroops(state: GameState, unit: Unit): boolean {
  return standsOf(state, unit).some(isTroop);
}

function hasTroopsOrCamp(state: GameState, unit: Unit): boolean {
  return standsOf(state, unit).some((stand) => isTroop(stand) || isCamp(stand));
}

function hasListedArmy(state: GameState, unit: Unit): boolean {
  return armyOf(state, seatOfUnit(unit))?.list !== undefined;
}

function takeOffOf(units: readonly Unit[], place: TakeOffPlace): ArmyTakeOff {
  return { type: "army.take-off", args: { unitIds: units.map(({ id }) => id), place } };
}

// req: army.menu
/**
 * The places "Take off the table" offers for the selection: none when no unit is selected, a stand is
 * neither a troop nor a camp, or measure mode is on; only `lost` with a camp selected.
 */
export function takeOffPlaces(
  selection: Selection,
  state: GameState,
  { measureOn }: { measureOn: boolean },
): readonly TakeOffPlace[] {
  const stands = selectedUnits(selection, state).flatMap((unit) => standsOf(state, unit));
  if (measureOn || stands.length === 0 || !stands.every((s) => isTroop(s) || isCamp(s))) {
    return NO_PLACES;
  }
  return stands.some(isCamp) ? LOST_ONLY : ALL_PLACES;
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
function deploymentReserve(units: readonly Unit[], state: GameState): ArmyTakeOff | null {
  const listed = units.some((unit) => hasTroops(state, unit) && hasListedArmy(state, unit));
  return listed ? takeOffOf(units, "reserve") : null;
}

// req: army.delete-lost
function battleLost(units: readonly Unit[], state: GameState): ArmyTakeOff | null {
  return units.some((unit) => hasTroopsOrCamp(state, unit)) ? takeOffOf(units, "lost") : null;
}

// req: army.delete, army.delete-lost
/**
 * What Delete applies instead of removing the selection: back to reserve while the "Deployment" card
 * shows, lost once the battle's step is `done`; else null.
 */
export function deleteTakeOff(selection: Selection, state: GameState): ArmyTakeOff | null {
  const units = selectedUnits(selection, state);
  if (deploymentShown(state) !== null) {
    return deploymentReserve(units, state);
  }
  return state.battle?.step === "done" ? battleLost(units, state) : null;
}
