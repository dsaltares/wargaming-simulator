import { describe, expect, it } from "vitest";
import type { Base } from "../src/model/base.ts";
import { standsOverlap } from "../src/model/overlap.ts";
import { findFreeSpot } from "../src/model/placement.ts";
import { standAt as stand, tableWith as table } from "./states.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_25: Base = { shape: "round", diameter: 25 };
const ROUND_32: Base = { shape: "round", diameter: 32 };

describe("findFreeSpot", () => {
  it("[add.place#focus] keeps a free, on-table focus", () => {
    const state = table(stand(A, SQUARE, 0));

    expect(findFreeSpot(state, ROUND_32, 0, { x: 300, y: 200 })).toEqual({ x: 300, y: 200 });
  });

  it("[add.place#nearest] steps aside from a taken focus to 25–30 mm, overlapping nothing", () => {
    const state = table(stand(A, SQUARE, 0));

    const spot = findFreeSpot(state, SQUARE, 0, { x: 0, y: 0 });

    expect(spot).not.toBeNull();
    const placed = stand("BBBBBBBBBBBBBBBBBBBBB", SQUARE, spot?.x ?? 0, spot?.y ?? 0);
    const distance = Math.hypot(placed.position.x, placed.position.y);
    expect(distance).toBeGreaterThanOrEqual(25);
    expect(distance).toBeLessThanOrEqual(30);
    expect(standsOverlap(placed, stand(A, SQUARE, 0))).toBe(false);
  });

  it("[add.place#nearest] breaks ties within a ring by lower y, then lower x", () => {
    const state = table(stand(A, SQUARE, 0));

    expect(findFreeSpot(state, SQUARE, 0, { x: 0, y: 0 })).toEqual({ x: 0, y: -25 });
  });

  it("[add.place#nearest] moves an off-table focus onto the table", () => {
    const state = table();

    expect(findFreeSpot(state, ROUND_25, 0, { x: 2000, y: 0 })).toEqual({ x: 900, y: 0 });
  });

  it("[add.place#full] finds nothing on a table one stand covers", () => {
    const state = table(stand(A, { shape: "rect", width: 1829, depth: 1219 }, 0));

    expect(findFreeSpot(state, ROUND_25, 0, { x: 0, y: 0 })).toBeNull();
  });

  it("finds nothing for a base larger than the table", () => {
    const state = table();

    expect(findFreeSpot(state, { shape: "round", diameter: 1300 }, 0, { x: 0, y: 0 })).toBeNull();
  });
});
