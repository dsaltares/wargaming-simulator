import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import { gameOf } from "@wargaming/core/model/game-id.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { nanoid } from "nanoid";
import { useCallback, useSyncExternalStore } from "react";
import { adaptedCopies, copySelection, pastePlan, usableClipboard } from "#/logic/clipboard.ts";
import type { MeasureEvent } from "#/logic/measure.ts";
import { switchTerrainMode } from "#/logic/terrain-mode.ts";
import type { ClipboardStore } from "#/renderer/clipboard-store.ts";
import { removeSelection, type SelectionStore } from "#/renderer/selection-store.ts";
import { deleteSelectedPieces, selectPieces, type TerrainStore } from "#/renderer/terrain-store.ts";

export type ClipboardStores = {
  store: GameStore;
  selection: SelectionStore;
  terrain: TerrainStore;
  clipboard: ClipboardStore;
  measure: { dispatch(event: MeasureEvent): void };
};

export const PASTE_NO_ROOM_MESSAGE = "No free space on the table to paste.";
export const STORAGE_FULL_MESSAGE = "Couldn't copy: browser storage is full.";

/** What a Copy or Cut did: copied, found nothing selected, or couldn't store the copy. */
export type CopyOutcome = "copied" | "nothing" | "storage-full";

/** What a Paste did: pasted, found an empty clipboard, found no room for the units, or was rejected. */
export type PasteOutcome = "pasted" | "empty" | "no-room" | "rejected";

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
  const view = terrain.getState();
  return copySelection(store.getState(), selection.getSelection(), view.selection, {
    terrainMode: view.mode,
  });
}

// req: clip.copy, clip.storage-full, pack.clipboard
/** Replaces the clipboard with copies of the selection and the game's pack; changes nothing when there are none or they can't be stored. */
export function copySelected(stores: ClipboardStores): CopyOutcome {
  const copy = currentCopy(stores);
  if (copy === null) {
    return "nothing";
  }
  const game = gameOf(stores.store.getState());
  return stores.clipboard.set({ game, paste: copy }) ? "copied" : "storage-full";
}

// req: clip.cut, clip.storage-full
/** Copies the selection, then, once it is stored, applies one remove command, as "Delete" does outside the deployment. */
export function cutSelected(stores: ClipboardStores): CopyOutcome {
  const outcome = copySelected(stores);
  if (outcome !== "copied") {
    return outcome;
  }
  const { store, selection, terrain } = stores;
  if (terrain.getState().mode) {
    deleteSelectedPieces(terrain, store);
  } else {
    removeSelection(selection, store);
  }
  return outcome;
}

// req: clip.paste, clip.place, clip.place-units, clip.place-clamp, clip.mode, pack.clipboard, player.paste, troop.paste-general
/**
 * Applies one `table.paste` of the clipboard about `target`, switching terrain mode on for
 * pieces and off for units or tokens, and makes the copies the only selection; applies
 * nothing with an empty clipboard, one from another pack, or no room for the units.
 */
export function pasteClipboard(
  stores: ClipboardStores,
  target: PlanePoint,
  newId: () => EntityId = nanoid,
): PasteOutcome {
  const { store, clipboard } = stores;
  const copies = usableClipboard(clipboard.getState().contents, store.getState());
  if (copies === null) {
    return "empty";
  }
  const at = { x: roundMm(target.x), y: roundMm(target.y) };
  const game = store.getState();
  const args = pastePlan(game, adaptedCopies(game, copies), at, { newId });
  if (args === "no-room") {
    return "no-room";
  }
  switchTerrainMode(stores, { on: isTerrainOnly(args) });
  const result = store.dispatch({ type: "table.paste", args });
  if (!result.ok) {
    return "rejected";
  }
  selectPasted(stores, args);
  return "pasted";
}

function isTerrainOnly(args: TablePasteArgs): boolean {
  return args.units.length === 0 && args.looseTokens.length === 0;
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

// req: clip.menu, pack.clipboard
/** Whether "Cut" and "Copy" have something to copy, and "Paste" something this game's pack may paste. */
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
        clipboard.subscribe(listener),
      ];
      return () => {
        for (const unsubscribe of unsubscribers) {
          unsubscribe();
        }
      };
    },
    [store, selection, terrain, clipboard],
  );
  const canCopy = useSyncExternalStore(subscribe, () => currentCopy(stores) !== null);
  const canPaste = useSyncExternalStore(
    subscribe,
    () => usableClipboard(clipboard.getState().contents, store.getState()) !== null,
  );
  return { canCopy, canPaste };
}
