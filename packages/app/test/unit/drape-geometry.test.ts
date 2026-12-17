import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { distanceToLine } from "@wargaming/core/model/terrain-footprint.ts";
import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { describe, expect, it } from "vitest";
import { polygonArea } from "#/logic/terrain-scatter.ts";
import { type PlanMesh, pathMesh, polygonMesh, refine } from "#/renderer/terrain/drape-geometry.ts";

function triangles(mesh: PlanMesh): PlanePoint[][] {
  const out: PlanePoint[][] = [];
  for (let i = 0; i < mesh.triangles.length; i += 3) {
    out.push(mesh.triangles.slice(i, i + 3).map((index) => mesh.points[index] as PlanePoint));
  }
  return out;
}

function longestEdge(mesh: PlanMesh): number {
  return Math.max(
    ...triangles(mesh).flatMap(([a, b, c]) =>
      [
        [a, b],
        [b, c],
        [c, a],
      ].map(([p, q]) => Math.hypot((q?.x ?? 0) - (p?.x ?? 0), (q?.y ?? 0) - (p?.y ?? 0))),
    ),
  );
}

/** Each triangle's area, negative when it winds clockwise. */
function signedAreas(mesh: PlanMesh): number[] {
  return triangles(mesh).map(([a, b, c]) => {
    const [p, q, r] = [a, b, c] as [PlanePoint, PlanePoint, PlanePoint];
    return ((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)) / 2;
  });
}

describe("draped surfaces", () => {
  it("splits an oval's triangles until no edge is longer than 10 mm, keeping its area and facing up", () => {
    const outline = outlinePolygon({ outline: "oval", width: 254, depth: 203 });
    const mesh = refine(polygonMesh(outline));

    expect(longestEdge(mesh)).toBeLessThanOrEqual(10);
    const areas = signedAreas(mesh);
    expect(areas.every((area) => area >= 0)).toBe(true);
    expect(areas.reduce((sum, area) => sum + area, 0)).toBeCloseTo(polygonArea(outline), 3);
  });

  it("covers a path's ribbon and its two round caps", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ];
    const mesh = refine(pathMesh(line, 20));

    expect(longestEdge(mesh)).toBeLessThanOrEqual(10);
    const area = signedAreas(mesh).reduce((sum, value) => sum + value, 0);
    const disc = 12 * 20 * 20 * Math.sin(Math.PI / 12);
    expect(area).toBeCloseTo(100 * 40 + disc, 3);
    expect(signedAreas(mesh).every((value) => value >= 0)).toBe(true);
  });

  it("ends a bent path's ribbon at the line's end, even when the stations' lengths round past it", () => {
    for (let k = 0; k < 2000; k++) {
      const length = 50 + 0.137 * k;
      const end = { x: 80.3, y: length };
      const mesh = pathMesh([{ x: 0, y: 0 }, { x: 0, y: length }, end], 10);
      const farthest = Math.max(
        ...mesh.points.map((point) =>
          distanceToLine([{ x: 0, y: 0 }, { x: 0, y: length }, end], point),
        ),
      );

      expect(mesh.points.some((point) => Math.hypot(point.x - end.x, point.y - end.y) < 1e-9)).toBe(
        true,
      );
      expect(farthest).toBeLessThanOrEqual(10 + 1e-9);
    }
  });
});
