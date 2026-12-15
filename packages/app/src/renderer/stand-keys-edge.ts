import { keyBelongsElsewhere } from "./key-owners.ts";
import type { SelectionStore } from "./selection-store.ts";

export type StandKeysOptions = {
  selection: SelectionStore;
  /** Whether a drag or turn is in progress: keys then belong to it. */
  busy: () => boolean;
};

// req: select.click
/** Keys that act on the selected stands; returns the function that removes the listener. */
export function attachStandKeys({ selection, busy }: StandKeysOptions): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (keyBelongsElsewhere(event) || busy()) {
      return;
    }
    if (event.key === "Escape") {
      selection.dispatch({ type: "escape" });
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
