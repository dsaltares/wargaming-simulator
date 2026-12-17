import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { distanceToLine, terrainFootprint } from "@wargaming/core/model/terrain-footprint.ts";
import { describe, expect, it } from "vitest";
import { footprintOutline } from "#/logic/terrain-highlight.ts";

function bounds(points: readonly PlanePoint[]) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
}

function fence(points: PlanePoint[]): TerrainPiece {
  return {
    id: "fence-00000000000000",
    kind: "fence",
    position: { x: 0, y: 0 },
    facing: 0,
    size: { type: "path", width: 20, points },
  };
}

describe("footprintOutline", () => {
  it("[terrain-select.highlight#outline] a house at (100, 0) facing 900 spans x 49 to 151 and y -76 to 76", () => {
    const house: TerrainPiece = {
      id: "house-H-0000000000000",
      kind: "house",
      position: { x: 100, y: 0 },
      facing: 900,
      size: { type: "model" },
    };

    const [minX, maxX, minY, maxY] = bounds(footprintOutline(terrainFootprint(house)));

    expect(minX).toBeCloseTo(49, 6);
    expect(maxX).toBeCloseTo(151, 6);
    expect(minY).toBeCloseTo(-76, 6);
    expect(maxY).toBeCloseTo(76, 6);
  });

  it("[terrain-select.highlight#outline] a straight path's ribbon reaches its half width past each end", () => {
    const outline = footprintOutline(
      terrainFootprint(
        fence([
          { x: -300, y: 0 },
          { x: 300, y: 0 },
        ]),
      ),
    );

    const [minX, maxX, minY, maxY] = bounds(outline);
    expect([minX, maxX]).toEqual([-310, 310]);
    expect(minY).toBeCloseTo(-10, 6);
    expect(maxY).toBeCloseTo(10, 6);
  });

  it("[terrain-select.highlight#outline] a bent path's ribbon stays half its width off the line", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 200, y: 150 },
    ];

    const outline = footprintOutline(terrainFootprint(fence(line)));

    for (const point of outline) {
      const distance = distanceToLine(line, point);
      expect(distance).toBeGreaterThan(10 - 1e-9);
      expect(distance).toBeLessThanOrEqual(10 * Math.SQRT2 + 1e-9);
    }
  });

  it("[terrain-select.highlight#outline] a sharp bend's corners stay within twice the half width", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 10, y: 20 },
    ];

    const outline = footprintOutline(terrainFootprint(fence(line)));

    for (const point of outline) {
      expect(distanceToLine(line, point)).toBeLessThanOrEqual(20 + 1e-9);
    }
  });
});
