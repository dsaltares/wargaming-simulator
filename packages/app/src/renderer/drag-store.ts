import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { type DragState, IDLE_DRAG } from "#/logic/drag.ts";
import type { WheelFeedback } from "#/logic/wheel-feedback.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

/** The drag or wheel in progress: view state, never game state. */
export type DragView = {
  drag: DragState;
  /** What the wheel in progress shows; null when none is. */
  wheel: WheelFeedback | null;
  /** The dragged loose tokens where the drag draws them; empty when none is dragged. */
  loose: readonly LooseToken[];
};

/** Published by the drag edge. */
export type DragStore = ReadableStore<DragView> & {
  setDrag(drag: DragState): void;
  setWheel(wheel: WheelFeedback | null): void;
  setLoose(tokens: readonly LooseToken[]): void;
};

const NO_LOOSE: readonly LooseToken[] = [];

// req: drag.ghost, wheel.feedback, loose.drag
export function createDragStore(): DragStore {
  const { read, set } = createViewStore<DragView>({
    drag: IDLE_DRAG,
    wheel: null,
    loose: NO_LOOSE,
  });
  return {
    ...read,
    setDrag: (drag) => set({ drag }),
    setWheel: (wheel) => set({ wheel }),
    setLoose: (tokens) => set({ loose: tokens.length === 0 ? NO_LOOSE : tokens }),
  };
}
