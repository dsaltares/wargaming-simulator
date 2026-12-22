import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import { distanceToLine, insidePolygon } from "@wargaming/core/model/terrain-footprint.ts";
import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { describe, expect, it } from "vitest";
import { coastWater, oasisPool } from "#/logic/terrain-water.ts";

function area(outline: AreaSize["outline"], width: number, depth: number): AreaSize {
  return { type: "area", outline, width, depth };
}

function span(points: readonly PlanePoint[], axis: "x" | "y"): [number, number] {
  const values = points.map((point) => point[axis]);
  return [Math.min(...values), Math.max(...values)];
}

describe("an oasis's pool", () => {
  it("[terrain.looks#kinds] is the outline at 0.45 of its size, in the middle", () => {
    const pool = oasisPool(area("oval", 203, 152));
    expect(span(pool, "x")[1]).toBeCloseTo((203 * 0.45) / 2, 6);
    expect(span(pool, "y")[1]).toBeCloseTo((152 * 0.45) / 2, 6);
    expect(span(pool, "x")[0]).toBeCloseTo((-203 * 0.45) / 2, 6);
  });

  it("[terrain.looks#kinds] lies inside a half oval, centred on the same position", () => {
    const size = area("half-oval", 254, 127);
    const outline = outlinePolygon(size);
    const pool = oasisPool(size);
    expect(span(pool, "x")[1]).toBeCloseTo((254 * 0.45) / 2, 6);
    expect(span(pool, "y")[1] - span(pool, "y")[0]).toBeCloseTo(127 * 0.45, 6);
    for (const point of pool) {
      expect(insidePolygon(outline, point), `${point.x}, ${point.y}`).toBe(true);
    }
  });
});

describe("a coast's water", () => {
  const size = area("shore", 600, 80);
  const outline = outlinePolygon(size);
  const water = coastWater(size);
  const shore = outline.slice(2);

  it("[terrain.looks#kinds] reaches the flat side and both ends", () => {
    expect(water.slice(0, 2)).toEqual(outline.slice(0, 2));
    expect(span(water, "x")).toEqual([-300, 300]);
    expect(span(water, "y")[0]).toBe(-40);
  });

  it("[terrain.looks#kinds] stops 5 mm short of the shore all along it", () => {
    const front = water.slice(2);
    expect(front).toHaveLength(shore.length);
    for (const point of front) {
      expect(distanceToLine(shore, point), `${point.x}, ${point.y}`).toBeCloseTo(5, 0);
    }
    for (const point of front.slice(1, -1)) {
      expect(insidePolygon(outline, point), `${point.x}, ${point.y}`).toBe(true);
    }
    expect(front.map(({ x }) => x)).toEqual(shore.map(({ x }) => x));
  });
});
