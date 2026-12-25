import { describe, expect, it } from "vitest";
import { closedRing, itemAt, lastOf } from "#/lists.ts";

describe("lists", () => {
  it("itemAt gives the item, falsy ones included, and throws past either end", () => {
    expect(itemAt([0, 1], 0)).toBe(0);
    expect(() => itemAt([0, 1], 2)).toThrow("No item 2 in a list of 2");
    expect(() => itemAt([0, 1], -1)).toThrow("No item -1 in a list of 2");
  });

  it("lastOf gives the last item and throws on an empty list", () => {
    expect(lastOf([1, 2, 3])).toBe(3);
    expect(() => lastOf([])).toThrow("No item -1 in a list of 0");
  });

  it("closedRing repeats the first point and leaves an empty ring empty", () => {
    expect(closedRing(["a", "b"])).toEqual(["a", "b", "a"]);
    expect(closedRing([])).toEqual([]);
  });
});
