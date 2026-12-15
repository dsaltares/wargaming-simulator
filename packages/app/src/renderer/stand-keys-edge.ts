import type { GameStore } from "@wargaming/core/game-store.ts";
import { isDeleteKey } from "../logic/delete-selected.ts";
import { turnForKey } from "../logic/turn-keys.ts";
import { keyBelongsElsewhere } from "./key-owners.ts";
import { deleteSelected, type SelectionStore } from "./selection-store.ts";

export type StandKeysOptions = {
  store: GameStore;
  selection: SelectionStore;
  /** Whether a drag or turn is in progress: keys then belong to it. */
  busy: () => boolean;
  /** False while measure mode is on: Escape then belongs to the measure store. */
  enabled: () => boolean;
};

// req: select.click, rotate.keys, delete.selected
/** Keys that act on the selected stands; returns the function that removes the listener. */
export function attachStandKeys({ store, selection, busy, enabled }: StandKeysOptions): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (keyBelongsElsewhere(event) || busy()) {
      return;
    }
    if (event.key === "Escape") {
      // req: measure.mode
      if (enabled()) {
        selection.dispatch({ type: "escape" });
      }
      return;
    }
    if (isDeleteKey(event.key)) {
      event.preventDefault();
      deleteSelected(selection, store);
      return;
    }
    const turn = turnForKey(
      { code: event.code, shift: event.shiftKey },
      selection.getSelection(),
      store.getState(),
    );
    if (turn !== null) {
      store.dispatch(turn);
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
