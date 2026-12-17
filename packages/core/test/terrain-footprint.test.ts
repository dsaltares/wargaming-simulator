import { describe, expect, it } from "vitest";
import type { PlanePoint } from "#/model/geometry.ts";
import type { TerrainPiece } from "#/model/terrain.ts";
import {
  containsPoint,
  distanceToEdge,
  distanceToLine,
  type TerrainFootprint,
  terrainFootprint,
} from "#/model/terrain-footprint.ts";

const ID = "AAAAAAAAAAAAAAAAAAAAA";

function polygon(footprint: TerrainFootprint): PlanePoint[] {
  if (footprint.kind !== "polygon") {
    throw new Error(`expected a polygon, got ${footprint.kind}`);
  }
  return footprint.points;
}

function bounds(points: readonly PlanePoint[]) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

function path(kind: TerrainPiece["kind"], width: number, points: PlanePoint[]): TerrainPiece {
  return {
    id: ID,
    kind,
    position: { x: 0, y: 0 },
    facing: 0,
    size: { type: "path", width, points },
  };
}

const FENCE = path("fence", 13, [
  { x: -100, y: 0 },
  { x: 100, y: 0 },
]);

describe("terrain footprints", () => {
  it("[terrain.footprint#model] turns a house's rectangle about its position", () => {
    const house: TerrainPiece = {
      id: ID,
      kind: "house",
      position: { x: 100, y: 0 },
      facing: 900,
      size: { type: "model" },
    };
    const { minX, maxX, minY, maxY } = bounds(polygon(terrainFootprint(house)));
    expect(minX).toBeCloseTo(49, 9);
    expect(maxX).toBeCloseTo(151, 9);
    expect(minY).toBeCloseTo(-76, 9);
    expect(maxY).toBeCloseTo(76, 9);
  });

  it("[terrain.footprint#fence] widens a straight fence with round ends", () => {
    const footprint = terrainFootprint(FENCE);
    expect(containsPoint(footprint, { x: 0, y: 6 })).toBe(true);
    expect(containsPoint(footprint, { x: 106, y: 0 })).toBe(true);
    expect(containsPoint(footprint, { x: 0, y: 7 })).toBe(false);
    expect(containsPoint(footprint, { x: 107, y: 0 })).toBe(false);
  });

  it("keeps other paths straight and smooths rivers and roads, keeping their ends", () => {
    const bend = [
      { x: -100, y: 0 },
      { x: 0, y: 100 },
      { x: 100, y: 0 },
    ];
    const hedge = terrainFootprint(path("hedge", 25, bend));
    expect(hedge).toEqual({ kind: "path", line: bend, halfWidth: 12.5 });
    expect(containsPoint(hedge, { x: 0, y: 95 })).toBe(true);
    for (const kind of ["river", "road"] as const) {
      const smooth = terrainFootprint(path(kind, 20, bend));
      if (smooth.kind !== "path") {
        throw new Error("expected a path");
      }
      expect(smooth.line).toHaveLength(10);
      expect(smooth.line[0]).toEqual(bend[0]);
      expect(smooth.line.at(-1)).toEqual(bend[2]);
      expect(containsPoint(smooth, { x: 0, y: 95 })).toBe(false);
    }
  });

  it("gives a model size on a kind that isn't a model no outline", () => {
    const piece: TerrainPiece = { ...FENCE, size: { type: "model" } };
    expect(terrainFootprint(piece)).toEqual({ kind: "polygon", points: [] });
  });

  it("turns and places an area's outline", () => {
    const wood: TerrainPiece = {
      id: ID,
      kind: "wood",
      position: { x: 10, y: 20 },
      facing: 900,
      size: { type: "area", outline: "oval", width: 200, depth: 100 },
    };
    const footprint = terrainFootprint(wood);
    const { minX, maxX, minY, maxY } = bounds(polygon(footprint));
    expect([minX, maxX, minY, maxY].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([
      -40, 60, -80, 120,
    ]);
    expect(containsPoint(footprint, { x: 10, y: 110 })).toBe(true);
    expect(containsPoint(footprint, { x: 70, y: 20 })).toBe(false);
    expect(distanceToEdge(footprint, { x: 10, y: 20 })).toBeCloseTo(50, 2);
    expect(distanceToEdge(footprint, { x: 10, y: 130 })).toBeCloseTo(10, 2);
  });

  it("measures a path's distance to its edge inside and outside", () => {
    const footprint = terrainFootprint(FENCE);
    expect(distanceToEdge(footprint, { x: 0, y: 0 })).toBe(6.5);
    expect(distanceToEdge(footprint, { x: 0, y: 10 })).toBe(3.5);
    expect(distanceToEdge(footprint, { x: 103.5, y: 0 })).toBe(3);
  });

  it("treats a zero-length segment as its point", () => {
    const p = { x: 3, y: 4 };
    expect(distanceToLine([p, p], { x: 0, y: 0 })).toBe(5);
  });
});
