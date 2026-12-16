import { type DragState, IDLE_DRAG } from "#/logic/drag.ts";

/** The drag in progress, published by the drag edge: view state, never part of the game state. */
export type DragStore = {
  getDrag(): DragState;
  set(state: DragState): void;
  /** Called when the drag state changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: drag.ghost
export function createDragStore(): DragStore {
  let drag: DragState = IDLE_DRAG;
  const listeners = new Set<() => void>();
  return {
    getDrag: () => drag,
    set(state) {
      if (state !== drag) {
        drag = state;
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
