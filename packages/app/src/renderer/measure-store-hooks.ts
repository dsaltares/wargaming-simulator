import type { GameStore } from "@wargaming/core/game-store.ts";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { type RulerEnds, shownRuler, type Tool } from "../logic/measure.ts";
import type { MeasureStore } from "./measure-store.ts";

// req: measure.mode
/** The current tool, or null with measure mode off. */
export function useMeasureTool(measure: MeasureStore): Tool | null {
  const select = useCallback(() => measure.getMeasure().tool, [measure]);
  return useSyncExternalStore(measure.subscribe, select);
}

// req: measure.ruler
/** The shown ruler's ends, resolved against the game state on each render. */
export function useRuler(measure: MeasureStore, store: GameStore): RulerEnds | null {
  const state = useSyncExternalStore(measure.subscribe, measure.getMeasure);
  const game = useSyncExternalStore(store.subscribe, store.getState);
  return useMemo(() => shownRuler(state, game), [state, game]);
}
