import { describe, expect, it } from "vitest";
import type { PlanePoint } from "#/model/geometry.ts";
import { insidePolygon } from "#/model/terrain-footprint.ts";
import { BLOB_FACTORS, chaikin, outlinePolygon } from "#/model/terrain-outline.ts";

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

describe("terrain outlines", () => {
  it("[terrain.outline#blobs] lists each blob's radius factors", () => {
    expect(BLOB_FACTORS).toEqual({
      "blob-1": [1.0, 0.8, 0.95, 0.7, 1.0, 0.85, 0.9, 0.75],
      "blob-2": [0.9, 1.0, 0.7, 0.85, 1.0, 0.65, 0.95, 0.8],
      "blob-3": [1.0, 0.7, 0.9, 1.0, 0.75, 0.95, 0.7, 0.9],
    });
  });

  it("[terrain.outline#blobs] smooths the 8 blob points into 64", () => {
    const points = outlinePolygon({ outline: "blob-1", width: 200, depth: 100 });
    expect(points).toHaveLength(64);
    const { minX, maxX, minY, maxY } = bounds(points);
    expect(maxX).toBeLessThan(100);
    expect(minX).toBeGreaterThan(-100);
    expect(maxY).toBeLessThan(50);
    expect(minY).toBeGreaterThan(-50);
    expect(insidePolygon(points, { x: 70, y: 0 })).toBe(true);
    expect(insidePolygon(points, { x: 0, y: -46 })).toBe(false);
  });

  it("[terrain.outline#rounded-rect] spans the rectangle and cuts its corners", () => {
    const points = outlinePolygon({ outline: "rounded-rect", width: 254, depth: 152 });
    expect(points).toHaveLength(360);
    const { minX, maxX, minY, maxY } = bounds(points);
    expect(minX).toBeCloseTo(-127, 9);
    expect(maxX).toBeCloseTo(127, 9);
    expect(minY).toBeCloseTo(-76, 9);
    expect(maxY).toBeCloseTo(76, 9);
    expect(insidePolygon(points, { x: 127, y: 76 })).toBe(false);
    expect(insidePolygon(points, { x: 96.6, y: 45.6 })).toBe(true);
  });

  it("[terrain.flat-side#half-oval] spans the half ellipse over its flat side", () => {
    const points = outlinePolygon({ outline: "half-oval", width: 240, depth: 100 });
    const { minX, maxX, minY, maxY } = bounds(points);
    expect(minX).toBeCloseTo(-120, 1);
    expect(maxX).toBeCloseTo(120, 1);
    expect(minY).toBeCloseTo(-50, 1);
    expect(maxY).toBeCloseTo(50, 1);
    expect(insidePolygon(points, { x: 110, y: -49 })).toBe(true);
    expect(insidePolygon(points, { x: 0, y: 49 })).toBe(true);
    expect(insidePolygon(points, { x: 110, y: 0 })).toBe(false);
    expect(insidePolygon(points, { x: 0, y: -51 })).toBe(false);
  });

  it("[terrain.flat-side#shore] is full depth at the crests and 3/4 of it at the troughs", () => {
    const points = outlinePolygon({ outline: "shore", width: 640, depth: 60 });
    const depthAt = (x: number) => {
      const front = points.find((point) => Math.abs(point.x - x) < 1e-9 && point.y > -30);
      return (front?.y ?? Number.NaN) + 30;
    };
    for (const x of [-320, -160, 0, 160, 320]) {
      expect(depthAt(x), `x ${x}`).toBeCloseTo(60, 1);
    }
    for (const x of [-240, -80, 80, 240]) {
      expect(depthAt(x), `x ${x}`).toBeCloseTo(45, 1);
    }
    expect(points.slice(0, 2)).toEqual([
      { x: -320, y: -30 },
      { x: 320, y: -30 },
    ]);
  });

  it("[terrain.flat-side] keeps both new outlines counter-clockwise", () => {
    for (const outline of ["half-oval", "shore"] as const) {
      const points = outlinePolygon({ outline, width: 300, depth: 80 });
      const area = points.reduce((sum, p, i) => {
        const q = points[(i + 1) % points.length] as PlanePoint;
        return sum + p.x * q.y - q.x * p.y;
      }, 0);
      expect(area, outline).toBeGreaterThan(0);
    }
  });

  it("gives an oval one vertex per degree on its ellipse", () => {
    const points = outlinePolygon({ outline: "oval", width: 400, depth: 200 });
    expect(points).toHaveLength(360);
    expect(points[0]).toEqual({ x: 200, y: 0 });
    expect(points[90]?.x).toBeCloseTo(0, 9);
    expect(points[90]?.y).toBeCloseTo(100, 9);
    for (const { x, y } of points) {
      expect((x / 200) ** 2 + (y / 100) ** 2).toBeCloseTo(1, 8);
    }
  });

  it("cuts corners at a quarter and three quarters, keeping an open line's ends", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 8, y: 0 },
      { x: 8, y: 8 },
    ];
    expect(chaikin(line, 1, { closed: false })).toEqual([
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      { x: 8, y: 2 },
      { x: 8, y: 8 },
    ]);
    expect(chaikin(line, 1, { closed: true })).toHaveLength(6);
    expect(chaikin(line, 2, { closed: false })).toHaveLength(6);
    expect(chaikin(line.slice(0, 2), 3, { closed: false })).toEqual(line.slice(0, 2));
  });
});
