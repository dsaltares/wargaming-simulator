import { describe, expect, it } from "vitest";
import { polygonCentroid } from "#/logic/polygon-centroid.ts";

describe("polygonCentroid", () => {
  it("[deploy.render#open-battle] Open Battle's zone A has its centroid at (0, 457.15)", () => {
    const zoneA = [
      { x: -914.5, y: 304.8 },
      { x: 914.5, y: 304.8 },
      { x: 914.5, y: 609.5 },
      { x: -914.5, y: 609.5 },
    ];

    const centre = polygonCentroid(zoneA);

    expect(centre.x).toBeCloseTo(0, 6);
    expect(centre.y).toBeCloseTo(457.15, 6);
  });

  it("weights by area, not by vertices, and ignores the winding", () => {
    // An L of a 2 × 1 bar along the bottom and a 1 × 1 square on its left end.
    const clockwise = [
      { x: 0, y: 0 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 0 },
    ];

    for (const outline of [clockwise, [...clockwise].reverse()]) {
      const centre = polygonCentroid(outline);
      expect(centre.x).toBeCloseTo(5 / 6, 9);
      expect(centre.y).toBeCloseTo(5 / 6, 9);
    }
  });

  it("falls back to the vertices' mean when the outline has no area", () => {
    const flat = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 4, y: 0 },
    ];

    expect(polygonCentroid(flat)).toEqual({ x: 2, y: 0 });
  });
});
