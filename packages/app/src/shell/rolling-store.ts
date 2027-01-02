import type { AppliedStore } from "#/renderer/applied-store.ts";
import { createViewStore, type ReadableStore } from "#/renderer/view-store.ts";
import { BROWSER_TIMERS, type Timers } from "./shared-table.ts";

export const ROLLING_MESSAGE = "Rolling…";
export const ROLLING_DELAY_MS = 1000;

/** Whether "Rolling…" shows: from 1 second after one's own roll was asked for until it arrives or is refused. */
export type RollingView = { shown: boolean };

export type RollingStore = ReadableStore<RollingView> & {
  /** Follows `store`'s `isRolling()`, counting the second from the ask; returns the function that stops. */
  follow(store: Pick<AppliedStore, "subscribe" | "isRolling">, timers?: Timers): () => void;
};

// req: online.roll-wait
export function createRollingStore(): RollingStore {
  const { read, set } = createViewStore<RollingView>({ shown: false });
  return {
    ...read,
    follow(store, timers = BROWSER_TIMERS) {
      let cancel: (() => void) | undefined;
      const stopWaiting = () => {
        cancel?.();
        cancel = undefined;
      };
      const follow = () => {
        if (!store.isRolling()) {
          stopWaiting();
          set({ shown: false });
        } else if (cancel === undefined) {
          cancel = timers.after(ROLLING_DELAY_MS, () => set({ shown: true }));
        }
      };
      const unsubscribe = store.subscribe(follow);
      follow();
      return () => {
        unsubscribe();
        stopWaiting();
      };
    },
  };
}
