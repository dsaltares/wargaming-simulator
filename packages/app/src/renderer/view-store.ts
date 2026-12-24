import { createStore, type StoreApi } from "zustand/vanilla";
import { shallow } from "zustand/vanilla/shallow";

/** How a view store is read, `useStore` included; each store adds its own ways to change it. */
export type ReadableStore<State> = Omit<StoreApi<State>, "setState">;

/** A Zustand store whose `set` notifies only when a field changes; Zustand's own always does. */
export function createViewStore<State extends object>(
  initial: State,
): { read: ReadableStore<State>; set: (change: Partial<State>) => void } {
  const { setState, ...read } = createStore<State>(() => initial);
  return {
    read,
    set: (change) =>
      setState((state) => {
        const next = { ...state, ...change };
        return shallow(state, next) ? state : next;
      }),
  };
}
