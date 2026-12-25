import type { CommandResult } from "@wargaming/core/commands/command-result.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { nanoid } from "nanoid";
import { type GroupSpec, unitGroupArgs } from "#/logic/group-form.ts";
import { selectedStandIds } from "#/logic/selection.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";

export type GroupStores = { store: GameStore; selection: SelectionStore };

// req: unit.group-order
/** The stands the selection covers, in selection order. */
export function selectedStands({ store, selection }: GroupStores): Stand[] {
  const { stands } = store.getState();
  return selectedStandIds(selection.getSelection(), store.getState()).flatMap(
    (id) => stands.find((stand) => stand.id === id) ?? [],
  );
}

// req: unit.group-dialog, unit.group-order
/** Applies one `unit.group` of the selected stands; on success the new unit is all that's selected. */
export function groupSelected(
  { store, selection }: GroupStores,
  group: GroupSpec,
  newId: () => EntityId = nanoid,
): CommandResult {
  const standIds = selectedStandIds(selection.getSelection(), store.getState());
  const args = unitGroupArgs(group, standIds, newId());
  const result = store.dispatch({ type: "unit.group", args });
  if (result.ok) {
    selection.dispatch({ type: "added", unitId: args.unit.id });
  }
  return result;
}
