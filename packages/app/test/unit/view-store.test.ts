import { describe, expect, it } from "vitest";
import { createViewStore } from "#/renderer/view-store.ts";

describe("createViewStore", () => {
  it("merges a change, and notifies only when a field changed", () => {
    const { read, set } = createViewStore({ open: false, count: 1 });
    let changes = 0;
    const unsubscribe = read.subscribe(() => {
      changes += 1;
    });

    set({ open: true });
    expect(read.getState()).toEqual({ open: true, count: 1 });
    expect(changes).toBe(1);

    const before = read.getState();
    set({ open: true, count: 1 });
    expect(read.getState()).toBe(before);
    expect(changes).toBe(1);

    unsubscribe();
    set({ count: 2 });
    expect(changes).toBe(1);
  });
});
