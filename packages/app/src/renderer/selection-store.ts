import type { GameStore } from "@wargaming/core/game-store.ts";
import { removeSelected } from "#/logic/delete-selected.ts";
import {
  NOTHING_SELECTED,
  reduceSelection,
  type Selection,
  type SelectionEvent,
} from "#/logic/selection.ts";

/** The selection: view state, kept next to the camera store (design §5). */
export type SelectionStore = {
  getSelection(): Selection;
  dispatch(event: SelectionEvent): void;
  /** Called when the selection changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: select.click, select.toggle
export function createSelectionStore(initial: Selection = NOTHING_SELECTED): SelectionStore {
  let selection = initial;
  const listeners = new Set<() => void>();
  return {
    getSelection: () => selection,
    dispatch(event) {
      const next = reduceSelection(selection, event);
      if (next !== selection) {
        selection = next;
        for (const listener of [...listeners]) {
          listener();
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// req: select.highlight
/** Prunes units and stands that leave the game from the selection; returns the unsubscribe function. */
export function followGame(selection: SelectionStore, game: GameStore): () => void {
  const prune = () => {
    const { units, stands } = game.getState();
    selection.dispatch({
      type: "pruned",
      unitIds: units.map(({ id }) => id),
      standIds: stands.map(({ id }) => id),
    });
  };
  prune();
  return game.subscribe(prune);
}

// req: delete.selected
/** Applies one `units.remove` or `stands.remove` for the selection; pruning then empties it. */
export function deleteSelected(selection: SelectionStore, game: GameStore): void {
  const command = removeSelected(selection.getSelection());
  if (command !== null) {
    game.dispatch(command);
  }
}
