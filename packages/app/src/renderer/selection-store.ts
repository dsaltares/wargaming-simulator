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
  /** The selection a box would make, shown instead of the selection; null to show the selection. */
  preview(selection: Selection | null): void;
  /** What the highlight shows: the preview while there is one, else the selection. */
  getShown(): Selection;
  dispatch(event: SelectionEvent): void;
  /** Called when the selection changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

function sameSelection(a: Selection | null, b: Selection | null): boolean {
  return (
    a === b ||
    (a !== null &&
      b !== null &&
      a.kind === b.kind &&
      a.ids.length === b.ids.length &&
      a.ids.every((id, i) => id === b.ids[i]))
  );
}

// req: select.click, select.toggle, select.box-preview
export function createSelectionStore(initial: Selection = NOTHING_SELECTED): SelectionStore {
  let selection = initial;
  let previewed: Selection | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  return {
    getSelection: () => selection,
    preview(next) {
      if (!sameSelection(next, previewed)) {
        previewed = next;
        notify();
      }
    },
    getShown: () => previewed ?? selection,
    dispatch(event) {
      const next = reduceSelection(selection, event);
      if (next !== selection) {
        selection = next;
        notify();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// req: select.highlight, loose.select
/** Prunes units, stands and tokens that leave the game from the selection; returns the unsubscriber. */
export function followGame(selection: SelectionStore, game: GameStore): () => void {
  const prune = () => {
    const { units, stands, looseTokens = [] } = game.getState();
    selection.dispatch({
      type: "pruned",
      unitIds: units.map(({ id }) => id),
      standIds: stands.map(({ id }) => id),
      looseIds: looseTokens.map(({ id }) => id),
    });
  };
  prune();
  return game.subscribe(prune);
}

// req: delete.selected
/** Applies one `units.remove`, `stands.remove` or `loose.remove` for the selection; pruning then empties it. */
export function deleteSelected(selection: SelectionStore, game: GameStore): void {
  const command = removeSelected(selection.getSelection());
  if (command !== null) {
    game.dispatch(command);
  }
}
