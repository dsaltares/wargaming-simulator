import type { AppliedStore } from "./applied-store.ts";

// req: online.disconnected
/** Calls `cancel` at each change of the store while the game can't be changed; returns the unsubscribe function. */
export function cancelWhenCannotChange(
  store: Pick<AppliedStore, "subscribe" | "canChange">,
  cancel: () => void,
): () => void {
  return store.subscribe(() => {
    if (!store.canChange()) {
      cancel();
    }
  });
}
