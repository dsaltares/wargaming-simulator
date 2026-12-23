import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { useCallback, useSyncExternalStore } from "react";
import { selectedLooseToken } from "#/logic/loose-panel.ts";
import { coversOnePlayer, markedSeat, selectedUnits } from "#/logic/player-menu.ts";
import { isStandSelected, selectedStandIds } from "#/logic/selection.ts";
import { panelUnit } from "#/logic/token-panel.ts";
import type { SelectionStore } from "./selection-store.ts";

// req: select.highlight, select.box-preview
/**
 * Whether one stand is shown selected, alone or with its unit, a box's preview included: a change
 * re-renders only the stands it touches.
 */
export function useIsSelected(selection: SelectionStore, game: GameStore, id: EntityId): boolean {
  const subscribe = useSelectionAndGame(selection, game);
  const select = useCallback(
    () => isStandSelected(selection.getShown(), game.getState(), id),
    [selection, game, id],
  );
  return useSyncExternalStore(subscribe, select);
}

// req: delete.selected
export function useHasSelection(selection: SelectionStore): boolean {
  const select = useCallback(() => selection.getSelection().ids.length > 0, [selection]);
  return useSyncExternalStore(selection.subscribe, select);
}

// req: unit.group-dialog
/** How many stands the selection covers: every stand of each selected unit, or the selected stands. */
export function useSelectedStandCount(selection: SelectionStore, game: GameStore): number {
  const subscribe = useSelectionAndGame(selection, game);
  const select = useCallback(
    () => selectedStandIds(selection.getSelection(), game.getState()).length,
    [selection, game],
  );
  return useSyncExternalStore(subscribe, select);
}

// req: unit.group-dialog
/** Whether every stand the selection covers is of one player, following handovers too. */
export function useCoversOnePlayer(selection: SelectionStore, game: GameStore): boolean {
  const subscribe = useSelectionAndGame(selection, game);
  const select = useCallback(
    () => coversOnePlayer(selection.getSelection(), game.getState()),
    [selection, game],
  );
  return useSyncExternalStore(subscribe, select);
}

// req: player.menu
/** Whether at least one unit is selected; selected stands don't count. */
export function useHasSelectedUnit(selection: SelectionStore, game: GameStore): boolean {
  const subscribe = useSelectionAndGame(selection, game);
  const select = useCallback(
    () => selectedUnits(selection.getSelection(), game.getState()).length > 0,
    [selection, game],
  );
  return useSyncExternalStore(subscribe, select);
}

// req: player.menu
/** The seat every selected unit belongs to, following the game; null when they don't share one. */
export function useMarkedSeat(selection: SelectionStore, game: GameStore): Seat | null {
  const subscribe = useSelectionAndGame(selection, game);
  const select = useCallback(
    () => markedSeat(selection.getSelection(), game.getState()),
    [selection, game],
  );
  return useSyncExternalStore(subscribe, select);
}

// req: unit.edit-menu
/** The selected unit when exactly one unit is selected, else null. */
export function useSelectedUnit(selection: SelectionStore, game: GameStore): Unit | null {
  const subscribe = useSelectionAndGame(selection, game);
  const select = useCallback(() => {
    const { kind, ids } = selection.getSelection();
    const [id] = ids;
    if (kind !== "units" || ids.length !== 1) {
      return null;
    }
    return game.getState().units.find((unit) => unit.id === id) ?? null;
  }, [selection, game]);
  return useSyncExternalStore(subscribe, select);
}

function useSelectionAndGame(selection: SelectionStore, game: GameStore) {
  return useCallback(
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
}

// req: token.panel-unit
/** The unit the Tokens panel edits, following the selection and the game. */
export function usePanelUnit(selection: SelectionStore, game: GameStore): Unit | null {
  const subscribe = useSelectionAndGame(selection, game);
  const select = useCallback(
    () => panelUnit(selection.getSelection(), game.getState()),
    [selection, game],
  );
  return useSyncExternalStore(subscribe, select);
}

// req: loose.panel-number
/** The one selected loose token, following the selection and the game; else null. */
export function useSelectedLooseToken(
  selection: SelectionStore,
  game: GameStore,
): LooseToken | null {
  const subscribe = useSelectionAndGame(selection, game);
  const select = useCallback(
    () => selectedLooseToken(selection.getSelection(), game.getState()),
    [selection, game],
  );
  return useSyncExternalStore(subscribe, select);
}
