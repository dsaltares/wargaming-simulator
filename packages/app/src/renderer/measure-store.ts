import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  MEASURE_OFF,
  type MeasureEvent,
  type MeasureState,
  reduceMeasure,
} from "../logic/measure.ts";

/** The measure state: view state, kept next to the camera and selection stores (design §2). */
export type MeasureStore = {
  getMeasure(): MeasureState;
  dispatch(event: MeasureEvent): void;
  /** Called when the measure state changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: measure.mode, measure.lifetime
export function createMeasureStore(
  getGame: () => GameState,
  initial: MeasureState = MEASURE_OFF,
): MeasureStore {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getMeasure: () => state,
    dispatch(event) {
      const next = reduceMeasure(state, event, getGame());
      if (next !== state) {
        state = next;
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
