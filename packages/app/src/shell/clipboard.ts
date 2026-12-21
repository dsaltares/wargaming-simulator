import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { nanoid } from "nanoid";
import { useCallback, useSyncExternalStore } from "react";
import { copySelection, pastePlan } from "#/logic/clipboard.ts";
import type { ClipboardStore } from "#/renderer/clipboard-store.ts";
import { deleteSelected, type SelectionStore } from "#/renderer/selection-store.ts";
import { deleteSelectedPieces, selectPieces, type TerrainStore } from "#/renderer/terrain-store.ts";

export type ClipboardStores = {
  store: GameStore;
  selection: SelectionStore;
  terrain: TerrainStore;
  clipboard: ClipboardStore;
};

/** What the "Clipboard" section of the "Edit" menu does, and when its items are enabled. */
export type ClipboardMenuProps = {
  /** Whether "Cut" and "Copy" are enabled. */
  canCopy: boolean;
  /** Whether "Paste" is enabled. */
  canPaste: boolean;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
};

function currentCopy({ store, selection, terrain }: ClipboardStores): TablePasteArgs | null {
  const view = terrain.getTerrain();
  return copySelection(store.getState(), selection.getSelection(), view.selection, view.mode);
}

// req: clip.copy
/** Replaces the clipboard with copies of the selection; false, changing nothing, when nothing is selected. */
export function copySelected(stores: ClipboardStores): boolean {
  const copy = currentCopy(stores);
  if (copy === null) {
    return false;
  }
  stores.clipboard.set(copy);
  return true;
}

// req: clip.cut
/** Copies the selection, then applies the one remove command "Delete" applies. */
export function cutSelected(stores: ClipboardStores): void {
  if (!copySelected(stores)) {
    return;
  }
  const { store, selection, terrain } = stores;
  if (terrain.getTerrain().mode) {
    deleteSelectedPieces(terrain, store);
  } else {
    deleteSelected(selection, store);
  }
}

// req: clip.paste, clip.place
/**
 * Applies one `table.paste` of the clipboard about `target` and makes the copies the only
 * selection; false, applying nothing, with an empty clipboard or no room for the units.
 */
export function pasteClipboard(
  stores: ClipboardStores,
  target: PlanePoint,
  newId: () => EntityId = nanoid,
): boolean {
  const { store, clipboard } = stores;
  const copies = clipboard.get();
  if (copies === null) {
    return false;
  }
  const at = { x: roundMm(target.x), y: roundMm(target.y) };
  const args = pastePlan(store.getState(), copies, at, newId);
  if (args === "no-room") {
    return false;
  }
  const result = store.dispatch({ type: "table.paste", args });
  if (result.ok) {
    selectPasted(stores, args);
  }
  return result.ok;
}

function selectPasted({ selection, terrain }: ClipboardStores, args: TablePasteArgs): void {
  if (args.units.length > 0) {
    const ids = args.units.map(({ unit }) => unit.id);
    selection.dispatch({ type: "pasted", selection: { kind: "units", ids } });
  } else if (args.looseTokens.length > 0) {
    const ids = args.looseTokens.map(({ id }) => id);
    selection.dispatch({ type: "pasted", selection: { kind: "loose", ids } });
  } else {
    selectPieces(terrain, { type: "all", pieceIds: args.terrain.map(({ id }) => id) });
  }
}

// req: clip.menu
/** Whether "Cut" and "Copy" have something to copy, and "Paste" something to paste. */
export function useClipboardState(stores: ClipboardStores): {
  canCopy: boolean;
  canPaste: boolean;
} {
  const { store, selection, terrain, clipboard } = stores;
  const subscribe = useCallback(
    (listener: () => void) => {
      const unsubscribers = [
        store.subscribe(listener),
        selection.subscribe(listener),
        terrain.subscribe(listener),
      ];
      return () => {
        for (const unsubscribe of unsubscribers) {
          unsubscribe();
        }
      };
    },
    [store, selection, terrain],
  );
  const canCopy = useSyncExternalStore(subscribe, () => currentCopy(stores) !== null);
  const canPaste = useSyncExternalStore(clipboard.subscribe, () => clipboard.get() !== null);
  return { canCopy, canPaste };
}
