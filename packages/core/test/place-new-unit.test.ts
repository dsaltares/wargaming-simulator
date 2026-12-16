import { describe, expect, it } from "vitest";
import type { Base } from "#/model/base.ts";
import type { Stand } from "#/model/game-state.ts";
import { placeNewUnit } from "#/model/placement.ts";
import { standAt as stand, tableWith as table, unitOf } from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const NEW = "NNNNNNNNNNNNNNNNNNNNN";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_25: Base = { shape: "round", diameter: 25 };

function placedAt(stands: readonly Stand[] | null) {
  return stands?.map(({ position }) => position) ?? null;
}

describe("placeNewUnit", () => {
  const lone = unitOf("U-new-000000000000000", [NEW]);

  it("[state.placement] keeps a free, on-table start", () => {
    const state = table(stand(A, SQUARE, 0));

    expect(placedAt(placeNewUnit(state, lone, [stand(NEW, ROUND_25, 300, 200)]))).toEqual([
      { x: 300, y: 200 },
    ]);
  });

  it("[state.placement] breaks ties within a ring by lower y, then lower x", () => {
    const state = table(stand(A, SQUARE, 0));

    expect(placedAt(placeNewUnit(state, lone, [stand(NEW, SQUARE, 0, 0)]))).toEqual([
      { x: 0, y: -25 },
    ]);
  });

  it("[state.placement] moves an off-table start onto the table", () => {
    expect(placedAt(placeNewUnit(table(), lone, [stand(NEW, ROUND_25, 2000, 0)]))).toEqual([
      { x: 900, y: 0 },
    ]);
  });

  it("[state.placement] finds nothing for a base larger than the table", () => {
    const huge: Base = { shape: "round", diameter: 1300 };

    expect(placeNewUnit(table(), lone, [stand(NEW, huge, 0, 0)])).toBeNull();
  });
});
