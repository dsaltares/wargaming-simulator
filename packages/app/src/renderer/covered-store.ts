import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { useCallback, useSyncExternalStore } from "react";
import { previewedCovered, sameIds } from "#/logic/covered.ts";
import type { DragStore } from "./drag-store.ts";

/** The stands covered by area tokens, as the game and any drag preview show them: view state. */
export type CoveredStore = {
  isCovered(standId: EntityId): boolean;
  /** Called when the covered set changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: loose.cover-outline
/**
 * Works coverage out again only when the game or the drag store changes, so nothing runs per
 * frame at rest. It follows its sources only while someone listens.
 */
export function createCoveredStore(game: GameStore, drag: DragStore): CoveredStore {
  let covered: ReadonlySet<EntityId> = new Set();
  let unfollow: (() => void)[] = [];
  const listeners = new Set<() => void>();
  const update = () => {
    const next = previewedCovered(game.getState(), drag.getDrag(), drag.getLoose());
    if (!sameIds(next, covered)) {
      covered = next;
      for (const listener of [...listeners]) {
        listener();
      }
    }
  };
  return {
    isCovered: (standId) => covered.has(standId),
    subscribe(listener) {
      if (listeners.size === 0) {
        unfollow = [game.subscribe(update), drag.subscribe(update)];
        covered = previewedCovered(game.getState(), drag.getDrag(), drag.getLoose());
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          for (const stop of unfollow) {
            stop();
          }
          unfollow = [];
        }
      };
    },
  };
}

// req: loose.cover-outline
export function useIsCovered(covered: CoveredStore, id: EntityId): boolean {
  const select = useCallback(() => covered.isCovered(id), [covered, id]);
  return useSyncExternalStore(covered.subscribe, select);
}
