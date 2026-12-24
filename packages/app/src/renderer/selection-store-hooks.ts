import type { GameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { useCallback, useSyncExternalStore } from "react";
import { useStore } from "zustand/react";
import { selectedLooseToken } from "#/logic/loose-panel.ts";
import { coversOnePlayer, markedSeat, selectedUnits } from "#/logic/player-menu.ts";
import { isStandSelected, selectedStandIds } from "#/logic/selection.ts";
import { panelUnit } from "#/logic/token-panel.ts";
import { type SelectionStore, type SelectionView, shownSelection } from "./selection-store.ts";

/** What `select` reads from the selection and the game; re-renders only when that changes. */
export function useSelectionInGame<T>(
  selection: SelectionStore,
  game: GameStore,
  select: (view: SelectionView, game: GameState) => T,
): T {
  const subscribe = useCallback(
    (listener: () => void) => {
      const unsubscribeSelection = selection.subscribe(listener);
      const unsubscribeGame = game.subscribe(listener);
      return () => {
        unsubscribeSelection();
        unsubscribeGame();
      };
    },
    [selection, game],
  );
  return useSyncExternalStore(subscribe, () => select(selection.getState(), game.getState()));
}

// req: select.highlight, select.box-preview
/**
 * Whether one stand is shown selected, alone or with its unit, a box's preview included: a change
 * re-renders only the stands it touches.
 */
export function useIsSelected(selection: SelectionStore, game: GameStore, id: EntityId): boolean {
  return useSelectionInGame(selection, game, (view, state) =>
    isStandSelected(shownSelection(view), state, id),
  );
}

// req: delete.selected
export function useHasSelection(selection: SelectionStore): boolean {
  return useStore(selection, (view) => view.selection.ids.length > 0);
}

// req: unit.group-dialog
/** How many stands the selection covers: every stand of each selected unit, or the selected stands. */
export function useSelectedStandCount(selection: SelectionStore, game: GameStore): number {
  return useSelectionInGame(
    selection,
    game,
    (view, state) => selectedStandIds(view.selection, state).length,
  );
}

// req: unit.group-dialog
/** Whether every stand the selection covers is of one player, following handovers too. */
export function useCoversOnePlayer(selection: SelectionStore, game: GameStore): boolean {
  return useSelectionInGame(selection, game, (view, state) =>
    coversOnePlayer(view.selection, state),
  );
}

// req: player.menu
/** Whether at least one unit is selected; selected stands don't count. */
export function useHasSelectedUnit(selection: SelectionStore, game: GameStore): boolean {
  return useSelectionInGame(
    selection,
    game,
    (view, state) => selectedUnits(view.selection, state).length > 0,
  );
}

// req: player.menu
/** The seat every selected unit belongs to, following the game; null when they don't share one. */
export function useMarkedSeat(selection: SelectionStore, game: GameStore): Seat | null {
  return useSelectionInGame(selection, game, (view, state) => markedSeat(view.selection, state));
}

// req: unit.edit-menu
/** The selected unit when exactly one unit is selected, else null. */
export function useSelectedUnit(selection: SelectionStore, game: GameStore): Unit | null {
  return useSelectionInGame(selection, game, (view, state) => {
    const { kind, ids } = view.selection;
    const [id] = ids;
    if (kind !== "units" || ids.length !== 1) {
      return null;
    }
    return state.units.find((unit) => unit.id === id) ?? null;
  });
}

// req: token.panel-unit
/** The unit the Tokens panel edits, following the selection and the game. */
export function usePanelUnit(selection: SelectionStore, game: GameStore): Unit | null {
  return useSelectionInGame(selection, game, (view, state) => panelUnit(view.selection, state));
}

// req: loose.panel-number
/** The one selected loose token, following the selection and the game; else null. */
export function useSelectedLooseToken(
  selection: SelectionStore,
  game: GameStore,
): LooseToken | null {
  return useSelectionInGame(selection, game, (view, state) =>
    selectedLooseToken(view.selection, state),
  );
}
