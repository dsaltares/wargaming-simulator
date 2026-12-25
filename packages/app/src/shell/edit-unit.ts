import type { CommandResult } from "@wargaming/core/commands/command-result.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import { unitStands } from "@wargaming/core/model/formation.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { nanoid } from "nanoid";
import { casualtiesCommand } from "#/logic/casualties.ts";
import { handOverCommand } from "#/logic/player-menu.ts";
import { type ReformSpec, unitReformArgs } from "#/logic/reform-form.ts";
import { ungroupNames } from "#/logic/unit-names.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";

export type EditUnitStores = { store: GameStore; selection: SelectionStore };

/** The unit's stands, in its order, as the game has them now. */
export function standsOf(store: GameStore, unit: Unit): Stand[] {
  return unitStands(unit, store.getState().stands);
}

// req: unit.rename-dialog
export function renameUnit(store: GameStore, unitId: EntityId, name: string): CommandResult {
  return store.dispatch({ type: "unit.rename", args: { unitId, name } });
}

// req: unit.formation-dialog
/** Applies one `unit.reform` of the unit. */
export function reformUnit(store: GameStore, unitId: EntityId, reform: ReformSpec): CommandResult {
  return store.dispatch({ type: "unit.reform", args: unitReformArgs(unitId, reform) });
}

// req: troop.menu
/** Applies one `stand.set-general` of the stand. */
export function setGeneral(
  store: GameStore,
  standId: EntityId,
  { general }: { general: boolean },
): CommandResult {
  return store.dispatch({ type: "stand.set-general", args: { standId, general } });
}

// req: unit.casualty, unit.casualties-dialog
/** Applies one `stands.remove` of the unit's last `count` stands; the selection keeps what is left. */
export function removeCasualties(store: GameStore, unit: Unit, count: number): CommandResult {
  return store.dispatch(casualtiesCommand(unit, count));
}

// req: unit.ungroup-action
/** Applies one `unit.ungroup` of the unit; on success its new units are all that's selected. */
export function ungroupUnit(
  { store, selection }: EditUnitStores,
  unit: Unit,
  newId: () => EntityId = nanoid,
): CommandResult {
  const units = ungroupNames(unit.name, unit.standIds.length).map((name) => ({
    id: newId(),
    name,
  }));
  const result = store.dispatch({ type: "unit.ungroup", args: { unitId: unit.id, units } });
  if (result.ok) {
    selection.dispatch({ type: "ungrouped", unitIds: units.map(({ id }) => id) });
  }
  return result;
}

// req: player.menu
/** Applies one `units.set-player` giving the selected units to `seat`, unless all are its already. */
export function handOverSelected({ store, selection }: EditUnitStores, seat: Seat): void {
  const command = handOverCommand(selection.getSelection(), store.getState(), seat);
  if (command !== null) {
    store.dispatch(command);
  }
}
