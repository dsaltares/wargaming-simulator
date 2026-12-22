import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { describe, expect, it } from "vitest";
import {
  areaLimits,
  legalAreaSize,
  smallestAcross,
  wideEnoughAcross,
} from "#/logic/triumph/terrain.ts";

const MU = 20;

describe("Triumph! area sizes", () => {
  it("[pack.terrain-sizes#ranges] each Size and Shape has the rulebook's ranges and starting values", () => {
    expect(areaLimits({ size: "small", shape: "ordinary" })).toEqual({
      width: { min: 4, max: 8, start: 7 },
      depth: { min: 4, max: 6, start: 6 },
    });
    expect(areaLimits({ size: "large", shape: "ordinary" })).toEqual({
      width: { min: 6, max: 12, start: 12 },
      depth: { min: 6, max: 8, start: 8 },
    });
    expect(areaLimits({ size: "small", shape: "edge" })).toEqual({
      width: { min: 6, max: 12, start: 9 },
      depth: { min: 2, max: 4, start: 3 },
    });
    expect(areaLimits({ size: "large", shape: "edge" })).toEqual({
      width: { min: 9, max: 16, start: 12 },
      depth: { min: 3, max: 6, start: 5 },
    });
  });

  it("[pack.terrain-across#blob] Irregular 1 is about 4.6 MU across at 7 × 6 MU and 2.9 MU at 4 × 4; an oval at 4 × 4 is wide enough", () => {
    const blob = (width: number, depth: number) => ({
      outline: "blob-1" as const,
      width: width * MU,
      depth: depth * MU,
    });
    expect(smallestAcross(outlinePolygon(blob(7, 6))) / MU).toBeCloseTo(4.6, 1);
    expect(smallestAcross(outlinePolygon(blob(4, 4))) / MU).toBeCloseTo(2.9, 1);
    expect(wideEnoughAcross(blob(7, 6), "small")).toBe(true);
    expect(wideEnoughAcross(blob(4, 4), "small")).toBe(false);
    expect(wideEnoughAcross({ outline: "oval", width: 80, depth: 80 }, "small")).toBe(true);
    expect(wideEnoughAcross({ outline: "oval", width: 120, depth: 120 }, "large")).toBe(true);
    expect(wideEnoughAcross({ outline: "half-oval", width: 120, depth: 40 }, "small")).toBe(true);
  });

  it("[pack.terrain-across] a rounded rectangle is as wide across as its smaller side", () => {
    expect(
      smallestAcross(outlinePolygon({ outline: "rounded-rect", width: 160, depth: 100 })),
    ).toBeCloseTo(100, 0);
  });

  it("[pack.terrain-edit#sizes] 140 × 120 mm is legal as Small, 200 × 160 and 305 × 203 mm are not", () => {
    const small = { size: "small", shape: "ordinary" } as const;
    const large = { size: "large", shape: "ordinary" } as const;
    const oval = (width: number, depth: number) => ({ outline: "oval" as const, width, depth });
    expect(legalAreaSize(oval(140, 120), small)).toBe(true);
    expect(legalAreaSize(oval(200, 160), small)).toBe(false);
    expect(legalAreaSize(oval(200, 160), large)).toBe(true);
    expect(legalAreaSize(oval(305, 203), large)).toBe(false);
  });
});
