import { type ChangedEntities, type Held, isInterrupted } from "#/logic/changed-entities.ts";
import type { AppliedStore } from "./applied-store.ts";

/** A drag or turn that another player's step can end. */
export type Interruptible = {
  held(): Held;
  gameChanged(): void;
};

// req: online.interrupt
/**
 * At each of another player's steps, calls `interrupted` when it changed anything the gestures
 * hold; otherwise their previews follow the new game. Returns the unsubscribe function.
 */
export function cancelWhenOthersChange(
  store: Pick<AppliedStore, "onOthersChanged">,
  gestures: readonly Interruptible[],
  interrupted: () => void,
): () => void {
  return store.onOthersChanged((changed: ChangedEntities) => {
    if (gestures.some((gesture) => isInterrupted(gesture.held(), changed))) {
      interrupted();
    } else {
      for (const gesture of gestures) {
        gesture.gameChanged();
      }
    }
  });
}
