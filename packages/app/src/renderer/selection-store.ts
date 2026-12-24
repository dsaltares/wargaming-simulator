import type { GameStore } from "@wargaming/core/game-store.ts";
import { removeCommand, removeSelected } from "#/logic/delete-selected.ts";
import {
  NOTHING_SELECTED,
  reduceSelection,
  type Selection,
  type SelectionEvent,
} from "#/logic/selection.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

/** The selection, and the one a box would make while it is dragged. */
export type SelectionView = { selection: Selection; previewed: Selection | null };

/** The selection: view state, kept next to the camera store (design §5). */
export type SelectionStore = ReadableStore<SelectionView> & {
  getSelection(): Selection;
  /** The selection a box would make, shown instead of the selection; null to show the selection. */
  preview(selection: Selection | null): void;
  /** What the highlight shows: the preview while there is one, else the selection. */
  getShown(): Selection;
  dispatch(event: SelectionEvent): void;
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

/** What the highlight shows: the preview while there is one, else the selection. */
export function shownSelection({ selection, previewed }: SelectionView): Selection {
  return previewed ?? selection;
}

// req: select.click, select.toggle, select.box-preview
export function createSelectionStore(initial: Selection = NOTHING_SELECTED): SelectionStore {
  const { read, set } = createViewStore<SelectionView>({ selection: initial, previewed: null });
  const getSelection = () => read.getState().selection;
  return {
    ...read,
    getSelection,
    preview(next) {
      if (!sameSelection(next, read.getState().previewed)) {
        set({ previewed: next });
      }
    },
    getShown: () => shownSelection(read.getState()),
    dispatch: (event) => set({ selection: reduceSelection(getSelection(), event) }),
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

// req: delete.selected, army.delete
/** Applies what "Delete" applies for the selection; pruning then empties it. */
export function deleteSelected(selection: SelectionStore, game: GameStore): void {
  const command = removeSelected(selection.getSelection(), game.getState());
  if (command !== null) {
    game.dispatch(command);
  }
}

// req: clip.cut
/** Applies one `units.remove`, `stands.remove` or `loose.remove` for the selection, never an `army.take-off`. */
export function removeSelection(selection: SelectionStore, game: GameStore): void {
  const command = removeCommand(selection.getSelection());
  if (command !== null) {
    game.dispatch(command);
  }
}
