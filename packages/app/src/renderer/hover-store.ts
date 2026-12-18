import type { EntityId } from "@wargaming/core/model/ids.ts";

/**
 * The stand under the pointer, or null: view state, fed by the drag edge's hit test; and in
 * terrain mode the piece under it, fed by the terrain input edge.
 */
export type HoverStore = {
  getHovered(): EntityId | null;
  setHovered(standId: EntityId | null): void;
  /** The stand a swap drag would swap with on release, or null. */
  getSwapTarget(): EntityId | null;
  setSwapTarget(standId: EntityId | null): void;
  /** The loose token under the pointer when no stand is, or null. */
  getHoveredLoose(): EntityId | null;
  setHoveredLoose(looseId: EntityId | null): void;
  /** The terrain piece under the pointer in terrain mode, or null. */
  getHoveredPiece(): EntityId | null;
  setHoveredPiece(pieceId: EntityId | null): void;
  /** Called when the hovered stand or piece or the swap target changes; returns the unsubscriber. */
  subscribe(listener: () => void): () => void;
};

// req: unit.label, drag.swap, terrain-label.hover, loose.select
export function createHoverStore(): HoverStore {
  let hovered: EntityId | null = null;
  let hoveredLoose: EntityId | null = null;
  let hoveredPiece: EntityId | null = null;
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
    getHoveredLoose: () => hoveredLoose,
    setHoveredLoose(looseId) {
      if (looseId !== hoveredLoose) {
        hoveredLoose = looseId;
        notify();
      }
    },
    getHoveredPiece: () => hoveredPiece,
    setHoveredPiece(pieceId) {
      if (pieceId !== hoveredPiece) {
        hoveredPiece = pieceId;
        notify();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
