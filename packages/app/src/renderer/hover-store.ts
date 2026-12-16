import type { EntityId } from "@wargaming/core/model/ids.ts";

/** The stand under the pointer, or null: view state, fed by the drag edge's hit test. */
export type HoverStore = {
  getHovered(): EntityId | null;
  setHovered(standId: EntityId | null): void;
  /** Called when the hovered stand changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: unit.label
export function createHoverStore(): HoverStore {
  let hovered: EntityId | null = null;
  const listeners = new Set<() => void>();
  return {
    getHovered: () => hovered,
    setHovered(standId) {
      if (standId !== hovered) {
        hovered = standId;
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
