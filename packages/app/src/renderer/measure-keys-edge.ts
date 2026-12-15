import type { Tool } from "../logic/measure.ts";
import { keyBelongsElsewhere } from "./key-owners.ts";
import type { MeasureStore } from "./measure-store.ts";

// req: measure.mode
/** By physical position (`event.code`), so M and R stay put on any layout. */
const TOOL_KEYS: ReadonlyMap<string, Tool> = new Map([
  ["KeyM", "ruler"],
  ["KeyR", "range"],
]);

export type MeasureKeysOptions = {
  measure: MeasureStore;
  /** Whether a drag or turn is in progress: keys then belong to it. */
  busy: () => boolean;
};

// req: measure.mode, measure.lifetime
/** M, R and, in measure mode, Escape; returns the function that removes the listener. */
export function attachMeasureKeys({ measure, busy }: MeasureKeysOptions): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (keyBelongsElsewhere(event) || busy() || event.repeat) {
      return;
    }
    const tool = TOOL_KEYS.get(event.code);
    if (tool !== undefined && !event.ctrlKey && !event.metaKey && !event.altKey) {
      measure.dispatch({ type: "toggle", tool });
      return;
    }
    if (event.key === "Escape" && measure.getMeasure().tool !== null) {
      measure.dispatch({ type: "escape" });
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
