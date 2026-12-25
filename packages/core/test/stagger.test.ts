import { describe, expect, it } from "vitest";
import type { Base } from "#/model/base.ts";
import { staggeredLayout } from "#/model/stagger.ts";

const ROUND_25: Base = { shape: "round", diameter: 25 };

function rounds(count: number): { base: Base }[] {
  return Array.from({ length: count }, () => ({ base: ROUND_25 }));
}

describe("staggeredLayout", () => {
  it("[state.stagger#files] lays five stands out in rows of 2 and 3", () => {
    expect(
      staggeredLayout(rounds(5), { files: 2, chain: 25, facing: 0, centre: { x: 0, y: 0 } }),
    ).toEqual([
      { x: -18.5, y: 19.2 },
      { x: 18.5, y: 19.2 },
      { x: -37, y: -12.8 },
      { x: 0, y: -12.8 },
      { x: 37, y: -12.8 },
    ]);
  });

  it("[state.stagger-place#turned] turns a 1-file layout to face east", () => {
    expect(
      staggeredLayout(rounds(3), { files: 1, chain: 25, facing: 900, centre: { x: 0, y: 0 } }),
    ).toEqual([
      { x: 21.3, y: 0 },
      { x: -10.7, y: 18.5 },
      { x: -10.7, y: -18.5 },
    ]);
  });

  it("spaces mixed stands by the largest footprint", () => {
    const members = [{ base: ROUND_25 }, { base: { shape: "rect", width: 50, depth: 25 } as Base }];
    expect(
      staggeredLayout(members, { files: 1, chain: 0, facing: 0, centre: { x: 0, y: 0 } }),
    ).toEqual([
      { x: 12.5, y: 12.5 },
      { x: -12.5, y: -12.5 },
    ]);
  });
});
