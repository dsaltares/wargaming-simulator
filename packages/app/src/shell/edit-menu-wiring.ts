import type { GameStore } from "@wargaming/core/game-store.ts";
import { type DialogSubject, isSubjectGone } from "#/logic/dialog-subject.ts";
import { isMac } from "#/logic/platform.ts";
import { defaultUnitName } from "#/logic/unit-names.ts";
import {
  useGame,
  useHasPieces,
  useHasUnits,
  useTerrainPiece,
} from "#/renderer/game-store-hooks.ts";
import { useMeasureTool } from "#/renderer/measure-store-hooks.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import { deleteSelected } from "#/renderer/selection-store.ts";
import { useHasSelection } from "#/renderer/selection-store-hooks.ts";
import { deleteSelectedPieces, selectAllPieces, selectPieces } from "#/renderer/terrain-store.ts";
import {
  useHasPieceSelection,
  useOnlySelectedPiece,
  useTerrainMode,
} from "#/renderer/terrain-store-hooks.ts";
import { useUnits, useUnitsChoice } from "#/renderer/units-store-hooks.ts";
import type { AppStores } from "./app-stores.ts";
import { useClipboardMenu } from "./clipboard-wiring.ts";
import type { EditMenuProps, SelectMenuProps } from "./edit-menu.tsx";
import { type EditablePiece, isEditable } from "./edit-terrain-dialog.tsx";
import { groupOrWarn, useCanGroup, useEditUnit, usePlayerSubmenu } from "./edit-unit-wiring.ts";
import { selectedStands } from "./group-selected.ts";
import { useTakeOffSubmenu } from "./triumph/take-off-submenu.tsx";

type SelectionStores = Pick<AppStores, "store" | "selection" | "terrain" | "platform">;

// req: select.menu, terrain-select.all, terrain-mode.exclusive
/**
 * What the "Select" menu does: it reads neither the measure store nor the drag; in terrain mode it
 * selects pieces and never a unit.
 */
function useSelectMenu(
  { store, selection, terrain, platform }: SelectionStores,
  { terrainOn }: { terrainOn: boolean },
): SelectMenuProps {
  const hasUnits = useHasUnits(store);
  const hasPieces = useHasPieces(store);
  const hasStandSelection = useHasSelection(selection);
  const hasPieceSelection = useHasPieceSelection(terrain);
  return {
    canSelectAll: terrainOn ? hasPieces : hasUnits,
    hasSelection: terrainOn ? hasPieceSelection : hasStandSelection,
    mac: isMac(platform),
    onSelectAll: () =>
      terrain.getState().mode
        ? selectAllPieces(terrain, store)
        : selection.dispatch({ type: "all", unitIds: store.getState().units.map(({ id }) => id) }),
    onDeselectAll: () =>
      terrain.getState().mode
        ? selectPieces(terrain, { type: "cleared" })
        : selection.dispatch({ type: "cleared" }),
  };
}

// req: delete.selected, terrain-delete.selected
/** The "Delete" button: the selected pieces in terrain mode, else the selected units or stands. */
function useDelete(
  { store, selection, terrain }: SelectionStores,
  { terrainOn, measureOn }: { terrainOn: boolean; measureOn: boolean },
): { canDelete: boolean; onDelete: () => void } {
  const hasStandSelection = useHasSelection(selection);
  const hasPieceSelection = useHasPieceSelection(terrain);
  return {
    canDelete: terrainOn ? hasPieceSelection : hasStandSelection && !measureOn,
    onDelete: () =>
      terrain.getState().mode
        ? deleteSelectedPieces(terrain, store)
        : deleteSelected(selection, store),
  };
}

// req: terrain-edit.dialog
/** The one selected area or path in terrain mode, and what resizes it. */
function useEditTerrain({
  store,
  terrain,
}: Pick<AppStores, "store" | "terrain">): EditMenuProps["editTerrain"] {
  const piece = useTerrainPiece(store, useOnlySelectedPiece(terrain) ?? "");
  return {
    piece: isEditable(piece) ? piece : null,
    onResize: (resized: EditablePiece, size) =>
      store.dispatch({ type: "terrain.resize", args: { terrainId: resized.id, size } }),
  };
}

// req: online.interrupt
function useIsGone(store: GameStore): (subject: DialogSubject) => boolean {
  const units = useGame(store, (game) => game.units);
  const terrain = useGame(store, (game) => game.terrain);
  return (subject) => isSubjectGone(subject, { units, terrain });
}

// req: clip.menu, select.menu, delete.selected, unit.group-dialog, unit.edit-menu, terrain-edit.dialog, army.menu
/** Everything the "Edit" menu shows and does. */
export function useEditMenu(stores: AppStores): EditMenuProps {
  const { store, units } = stores;
  const measureOn = useMeasureTool(stores.measure) !== null;
  const terrainOn = useTerrainMode(stores.terrain);
  const pack = usePack(store);
  return {
    clipboard: useClipboardMenu(stores, { measureOn }),
    select: useSelectMenu(stores, { terrainOn }),
    ...useDelete(stores, { terrainOn, measureOn }),
    group: {
      enabled: useCanGroup(stores, { measureOn }),
      defaultName: () => defaultUnitName(store.getState()),
      selectedStands: () => selectedStands(stores),
      onGroup: (group) => groupOrWarn(stores, group),
    },
    editUnit: useEditUnit(stores, { measureOn }),
    player: usePlayerSubmenu(stores, { measureOn }),
    takeOff: useTakeOffSubmenu(stores, { measureOn }),
    editTerrain: useEditTerrain(stores),
    units: useUnits(units),
    unitsChoice: useUnitsChoice(units),
    gameId: pack.id,
    formations: pack.formations,
    troops: pack.troops.length > 0,
    isGone: useIsGone(store),
  };
}
