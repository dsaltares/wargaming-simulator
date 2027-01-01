import type { GameStore } from "@wargaming/core/game-store.ts";
import { casualtyForKey } from "#/logic/casualties.ts";
import { isDeleteKey } from "#/logic/delete-selected.ts";
import { turnTarget } from "#/logic/selection.ts";
import { turnForKey } from "#/logic/turn-keys.ts";
import type { AppliedStore } from "./applied-store.ts";
import { keyBelongsElsewhere } from "./key-owners.ts";
import { packOf } from "./pack-hooks.ts";
import { deleteSelected, type SelectionStore } from "./selection-store.ts";

export type StandKeysOptions = {
  /** The keys that change the game do nothing while it can't be changed. */
  store: AppliedStore;
  selection: SelectionStore;
  /** Whether a drag or turn is in progress: keys then belong to it. */
  busy: () => boolean;
  /** False while measure mode is on: the keys then do nothing, and Escape belongs to it. */
  enabled: () => boolean;
};

// req: unit.casualty, pack.hidden
/** The casualty command for X, which does nothing in a pack without formations. */
function casualtyCommand(event: KeyboardEvent, store: GameStore, selection: SelectionStore) {
  if (!packOf(store).formations) {
    return null;
  }
  return casualtyForKey(
    { code: event.code, ctrl: event.ctrlKey, meta: event.metaKey },
    selection.getSelection(),
    store.getState(),
  );
}

// req: rotate.keys, delete.selected, unit.casualty, pack.hidden
/** Delete, the turn keys and X, on the selected stands. */
function changeSelected(
  event: KeyboardEvent,
  { store, selection }: Pick<StandKeysOptions, "store" | "selection">,
): void {
  if (isDeleteKey(event.key)) {
    event.preventDefault();
    deleteSelected(selection, store);
    return;
  }
  const command =
    turnForKey(
      { code: event.code, shift: event.shiftKey },
      turnTarget(selection.getSelection(), store.getState()),
      store.getState(),
    ) ?? casualtyCommand(event, store, selection);
  if (command !== null) {
    store.dispatch(command);
  }
}

// req: select.click, rotate.keys, delete.selected, measure.exclusive, unit.casualty, pack.hidden
// req: online.disconnected
/** Keys that act on the selected stands; returns the function that removes the listener. */
export function attachStandKeys({ store, selection, busy, enabled }: StandKeysOptions): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (keyBelongsElsewhere(event) || busy() || !enabled()) {
      return;
    }
    if (event.key === "Escape") {
      selection.dispatch({ type: "escape" });
      return;
    }
    if (store.canChange()) {
      changeSelected(event, { store, selection });
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
