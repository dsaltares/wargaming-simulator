import type { EntityId } from "@wargaming/core/model/ids.ts";
import { useCallback, useSyncExternalStore } from "react";
import type { SelectionStore } from "./selection-store.ts";

// req: select.highlight
/** Whether one stand is selected: a selection change re-renders only the stands it touches. */
export function useIsSelected(selection: SelectionStore, id: EntityId): boolean {
  const select = useCallback(() => selection.getSelection().includes(id), [selection, id]);
  return useSyncExternalStore(selection.subscribe, select);
}
