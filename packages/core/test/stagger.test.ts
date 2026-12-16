import { describe, expect, it } from "vitest";
import type { Base } from "#/model/base.ts";
import { staggeredLayout } from "#/model/stagger.ts";

const ROUND_25: Base = { shape: "round", diameter: 25 };

function rounds(count: number): { base: Base }[] {
  return Array.from({ length: count }, () => ({ base: ROUND_25 }));
}

describe("staggeredLayout", () => {
  it("[state.stagger#files] lays five stands out in rows of 2 and 3", () => {
    expect(staggeredLayout(rounds(5), 2, 25, 0, { x: 0, y: 0 })).toEqual([
      { x: -18, y: 19 },
      { x: 19, y: 19 },
      { x: -37, y: -13 },
      { x: 0, y: -13 },
      { x: 37, y: -13 },
    ]);
  });

  it("[state.stagger-place#turned] turns a 1-file layout to face east", () => {
    expect(staggeredLayout(rounds(3), 1, 25, 900, { x: 0, y: 0 })).toEqual([
      { x: 21, y: 0 },
      { x: -11, y: 19 },
      { x: -11, y: -18 },
    ]);
  });

  it("spaces mixed stands by the largest footprint", () => {
    const members = [{ base: ROUND_25 }, { base: { shape: "rect", width: 50, depth: 25 } as Base }];
    expect(staggeredLayout(members, 1, 0, 0, { x: 0, y: 0 })).toEqual([
      { x: 13, y: 13 },
      { x: -12, y: -12 },
    ]);
  });
});
