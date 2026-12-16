import type { EntityId } from "@wargaming/core/model/ids.ts";

/** The stand under the pointer, or null: view state, fed by the drag edge's hit test. */
export type HoverStore = {
  getHovered(): EntityId | null;
  setHovered(standId: EntityId | null): void;
  /** The stand a swap drag would swap with on release, or null. */
  getSwapTarget(): EntityId | null;
  setSwapTarget(standId: EntityId | null): void;
  /** Called when the hovered stand or the swap target changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: unit.label, drag.swap
export function createHoverStore(): HoverStore {
  let hovered: EntityId | null = null;
  let swapTarget: EntityId | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  return {
    getHovered: () => hovered,
    setHovered(standId) {
      if (standId !== hovered) {
        hovered = standId;
        notify();
      }
    },
    getSwapTarget: () => swapTarget,
    setSwapTarget(standId) {
      if (standId !== swapTarget) {
        swapTarget = standId;
        notify();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
