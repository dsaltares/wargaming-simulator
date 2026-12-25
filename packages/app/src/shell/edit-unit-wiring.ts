import { toast } from "sonner";
import type { GroupSpec } from "#/logic/group-form.ts";
import { usePlayers } from "#/renderer/game-store-hooks.ts";
import {
  useCoversOnePlayer,
  useHasSelectedUnit,
  useMarkedSeat,
  useSelectedStandCount,
  useSelectedUnit,
} from "#/renderer/selection-store-hooks.ts";
import { NO_ROOM_MESSAGE } from "./add-unit.ts";
import type { AppStores } from "./app-stores.ts";
import {
  handOverSelected,
  reformUnit,
  removeCasualties,
  renameUnit,
  setGeneral,
  standsOf,
  ungroupUnit,
} from "./edit-unit.ts";
import type { EditUnitSubmenuProps } from "./edit-unit-submenu.tsx";
import { groupSelected } from "./group-selected.ts";
import type { PlayerSubmenuProps } from "./player-submenu.tsx";

// req: shell.toolbar, table.render, camera.reset, unit.add-place, unit.no-room, delete.selected, measure.mode
// req: unit.group-dialog
// req: measure.exclusive
// req: unit.edit-menu, troop.menu
/** The "Edit unit" menu's unit and actions: enabled for exactly one unit outside measure mode. */
export function useEditUnit(
  { store, selection }: Pick<AppStores, "store" | "selection">,
  { measureOn }: { measureOn: boolean },
): EditUnitSubmenuProps {
  const selected = useSelectedUnit(selection, store);
  return {
    unit: measureOn ? null : selected,
    standsOf: (unit) => standsOf(store, unit),
    onRename: (unit, name) => renameUnit(store, unit.id, name),
    onReform: (unit, reform) => {
      const result = reformUnit(store, unit.id, reform);
      if (!result.ok && result.error.code === "no-room") {
        toast(NO_ROOM_MESSAGE);
      }
    },
    onCasualties: (unit, count) => removeCasualties(store, unit, count),
    onUngroup: (unit) => ungroupUnit({ store, selection }, unit),
    onSetGeneral: (stand, general) => setGeneral(store, stand.id, { general }),
  };
}

// req: player.menu
/** The "Player" submenu: enabled for at least one selected unit outside measure mode. */
export function usePlayerSubmenu(
  stores: Pick<AppStores, "store" | "selection">,
  { measureOn }: { measureOn: boolean },
): PlayerSubmenuProps {
  const { store, selection } = stores;
  const hasUnit = useHasSelectedUnit(selection, store);
  return {
    enabled: hasUnit && !measureOn,
    players: usePlayers(store),
    marked: useMarkedSeat(selection, store),
    onChoose: (seat) => handOverSelected(stores, seat),
  };
}

// req: unit.group-dialog
/** Whether "Group" is enabled: two stands or more, all of one player, outside measure mode. */
export function useCanGroup(
  { store, selection }: Pick<AppStores, "store" | "selection">,
  { measureOn }: { measureOn: boolean },
): boolean {
  const count = useSelectedStandCount(selection, store);
  const onePlayer = useCoversOnePlayer(selection, store);
  return count >= 2 && onePlayer && !measureOn;
}

// req: unit.group-dialog, unit.no-room
export function groupOrWarn(
  stores: Pick<AppStores, "store" | "selection">,
  group: GroupSpec,
): void {
  const result = groupSelected(stores, group);
  if (!result.ok && result.error.code === "no-room") {
    toast(NO_ROOM_MESSAGE);
  }
}
