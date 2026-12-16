import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { useCallback, useSyncExternalStore } from "react";
import { isStandSelected } from "#/logic/selection.ts";
import type { SelectionStore } from "./selection-store.ts";

// req: select.highlight
/**
 * Whether one stand is selected, alone or with its unit: a change re-renders only the stands it
 * touches.
 */
export function useIsSelected(selection: SelectionStore, game: GameStore, id: EntityId): boolean {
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
  const select = useCallback(
    () => isStandSelected(selection.getSelection(), game.getState(), id),
    [selection, game, id],
  );
  return useSyncExternalStore(subscribe, select);
}

// req: delete.selected
export function useHasSelection(selection: SelectionStore): boolean {
  const select = useCallback(() => selection.getSelection().ids.length > 0, [selection]);
  return useSyncExternalStore(selection.subscribe, select);
}
