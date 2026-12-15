import type { GameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  type MeasureLabelSpot,
  type MeasureState,
  type RangeRing,
  type RulerEnds,
  shownLabel,
  shownRange,
  shownRuler,
  type Tool,
} from "../logic/measure.ts";
import type { MeasureStore } from "./measure-store.ts";

// req: measure.mode
/** The current tool, or null with measure mode off. */
export function useMeasureTool(measure: MeasureStore): Tool | null {
  const select = useCallback(() => measure.getMeasure().tool, [measure]);
  return useSyncExternalStore(measure.subscribe, select);
}

/** The shown measurement resolved against the game state on each render. */
function useShown<T>(
  measure: MeasureStore,
  store: GameStore,
  resolve: (state: MeasureState, game: GameState) => T,
): T {
  const state = useSyncExternalStore(measure.subscribe, measure.getMeasure);
  const game = useSyncExternalStore(store.subscribe, store.getState);
  return useMemo(() => resolve(state, game), [resolve, state, game]);
}

// req: measure.ruler
/** The shown ruler's ends. */
export function useRuler(measure: MeasureStore, store: GameStore): RulerEnds | null {
  return useShown(measure, store, shownRuler);
}

// req: measure.range
/** The shown range ring. */
export function useRange(measure: MeasureStore, store: GameStore): RangeRing | null {
  return useShown(measure, store, shownRange);
}

// req: measure.ruler, measure.range
/** The shown measurement's distance and label point. */
export function useMeasureLabel(measure: MeasureStore, store: GameStore): MeasureLabelSpot | null {
  return useShown(measure, store, shownLabel);
}
