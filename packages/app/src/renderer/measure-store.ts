import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  MEASURE_OFF,
  type MeasureEvent,
  type MeasureState,
  reduceMeasure,
} from "#/logic/measure.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

/** The measure state: view state, kept next to the camera and selection stores (design §2). */
export type MeasureStore = ReadableStore<MeasureState> & {
  dispatch(event: MeasureEvent): void;
};

// req: measure.mode, measure.lifetime
export function createMeasureStore(
  getGame: () => GameState,
  initial: MeasureState = MEASURE_OFF,
): MeasureStore {
  const { read, set } = createViewStore(initial);
  return {
    ...read,
    dispatch: (event) => set(reduceMeasure(read.getState(), event, getGame())),
  };
}
