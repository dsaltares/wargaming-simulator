import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { type DragState, IDLE_DRAG } from "#/logic/drag.ts";
import type { WheelFeedback } from "#/logic/wheel-feedback.ts";

/** The drag or wheel in progress, published by the drag edge: view state, never game state. */
export type DragStore = {
  getDrag(): DragState;
  set(state: DragState): void;
  /** What the wheel in progress shows; null when none is. */
  getWheel(): WheelFeedback | null;
  setWheel(feedback: WheelFeedback | null): void;
  /** The dragged loose tokens where the drag draws them; empty when none is dragged. */
  getLoose(): readonly LooseToken[];
  setLoose(tokens: readonly LooseToken[]): void;
  /** Called when the drag state changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

const NO_LOOSE: readonly LooseToken[] = [];

// req: drag.ghost, wheel.feedback, loose.drag
export function createDragStore(): DragStore {
  let drag: DragState = IDLE_DRAG;
  let wheel: WheelFeedback | null = null;
  let loose = NO_LOOSE;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  return {
    getDrag: () => drag,
    set(state) {
      if (state !== drag) {
        drag = state;
        notify();
      }
    },
    getWheel: () => wheel,
    setWheel(feedback) {
      if (feedback !== wheel) {
        wheel = feedback;
        notify();
      }
    },
    getLoose: () => loose,
    setLoose(tokens) {
      const next = tokens.length === 0 ? NO_LOOSE : tokens;
      if (next !== loose) {
        loose = next;
        notify();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
