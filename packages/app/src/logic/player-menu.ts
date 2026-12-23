import type { UnitsSetPlayer } from "@wargaming/core/commands/units-set-player.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { seatOfUnit } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { type Selection, selectedStandIds, unitHolding } from "./selection.ts";

/** The selected units, in selection order; selected stands don't count. */
export function selectedUnits(selection: Selection, state: GameState): Unit[] {
  if (selection.kind !== "units") {
    return [];
  }
  return selection.ids.flatMap((id) => state.units.find((unit) => unit.id === id) ?? []);
}

function sharedSeat(units: readonly Unit[]): Seat | null {
  const seats = new Set(units.map(seatOfUnit));
  const [seat] = seats;
  return seats.size === 1 && seat !== undefined ? seat : null;
}

// req: player.menu
/** The seat "Player" marks: the one every selected unit belongs to; null when they don't share one. */
export function markedSeat(selection: Selection, state: GameState): Seat | null {
  return sharedSeat(selectedUnits(selection, state));
}

// req: player.menu
/** The `units.set-player` that gives the selected units to `seat`; null when it is the marked seat. */
export function handOverCommand(
  selection: Selection,
  state: GameState,
  seat: Seat,
): UnitsSetPlayer | null {
  const units = selectedUnits(selection, state);
  if (units.length === 0 || sharedSeat(units) === seat) {
    return null;
  }
  return { type: "units.set-player", args: { unitIds: units.map(({ id }) => id), player: seat } };
}

// req: unit.group-dialog
/** Whether every stand the selection covers is of one player. */
export function coversOnePlayer(selection: Selection, state: GameState): boolean {
  const units = selectedStandIds(selection, state).flatMap(
    (standId) => unitHolding(state, standId) ?? [],
  );
  return sharedSeat(units) !== null;
}
