import type { EntityId } from "@wargaming/core/model/ids.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

/**
 * What is under the pointer: view state, fed by the drag edge's hit test, and in terrain mode by
 * the terrain input edge.
 */
export type HoverView = {
  standId: EntityId | null;
  /** The loose token under the pointer when no stand is, or null. */
  looseId: EntityId | null;
  /** The terrain piece under the pointer in terrain mode, or null. */
  pieceId: EntityId | null;
  /** The stand a swap drag would swap with on release, or null. */
  swapTargetId: EntityId | null;
};

export type HoverStore = ReadableStore<HoverView> & {
  set(change: Partial<HoverView>): void;
};

const NOTHING_HOVERED: HoverView = {
  standId: null,
  looseId: null,
  pieceId: null,
  swapTargetId: null,
};

// req: unit.label, drag.swap, terrain-label.hover, loose.select
export function createHoverStore(): HoverStore {
  const { read, set } = createViewStore(NOTHING_HOVERED);
  return { ...read, set };
}
