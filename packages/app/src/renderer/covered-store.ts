import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { useStore } from "zustand/react";
import { previewedCovered, sameIds } from "#/logic/covered.ts";
import type { DragStore } from "./drag-store.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

/** The stands covered by area tokens, as the game and any drag preview show them: view state. */
export type CoveredStore = ReadableStore<{ standIds: ReadonlySet<EntityId> }> & {
  /** Keeps the covered set up to date with the game and the drag; returns the unfollow function. */
  follow(): () => void;
};

// req: loose.cover-outline
/**
 * While followed, works coverage out again only when the game or the drag store changes, so
 * nothing runs per frame at rest.
 */
export function createCoveredStore(game: GameStore, drag: DragStore): CoveredStore {
  const coveredNow = () => {
    const view = drag.getState();
    return previewedCovered(game.getState(), view.drag, view.loose);
  };
  const { read, set } = createViewStore({ standIds: coveredNow() });
  const update = () => {
    const standIds = coveredNow();
    if (!sameIds(standIds, read.getState().standIds)) {
      set({ standIds });
    }
  };
  return {
    ...read,
    follow() {
      update();
      const unfollowGame = game.subscribe(update);
      const unfollowDrag = drag.subscribe(update);
      return () => {
        unfollowGame();
        unfollowDrag();
      };
    },
  };
}

// req: loose.cover-outline
export function useIsCovered(covered: CoveredStore, id: EntityId): boolean {
  return useStore(covered, ({ standIds }) => standIds.has(id));
}
