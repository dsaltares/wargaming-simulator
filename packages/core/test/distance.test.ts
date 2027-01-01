import { describe, expect, it } from "vitest";
import type { Base } from "#/model/base.ts";
import {
  type Distance,
  footprintDistance,
  pointDistance,
  standDistance,
  standToPoint,
} from "#/model/distance.ts";
import { type Footprint, footprint } from "#/model/footprint.ts";
import type { Stand } from "#/model/game-state.ts";
import type { PlanePoint } from "#/model/geometry.ts";
import { standAt as stand } from "./fixtures.ts";
import { oval, randomBase, randomInt, round, seededRandom } from "./random-stands.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND = round(25);
const EXACT = 0.01;

type Expected = { distance: number; onA?: PlanePoint; onB?: PlanePoint };

/** The largest gap between the result and the expected distance and closest points. */
function offBy(result: Distance, expected: Expected): number {
  const gaps = [Math.abs(result.distance - expected.distance)];
  for (const [actual, wanted] of [
    [result.onA, expected.onA],
    [result.onB, expected.onB],
  ] as const) {
    if (wanted !== undefined) {
      gaps.push(Math.abs(actual.x - wanted.x), Math.abs(actual.y - wanted.y));
    }
  }
  return Math.max(...gaps);
}

describe("distance scenarios", () => {
  it("[state.distance#rect-round] a square and a round base 100 mm apart are 75 mm apart", () => {
    const result = standDistance(stand(A, SQUARE, 0), stand(B, ROUND, 100));

    expect(
      offBy(result, { distance: 75, onA: { x: 12.5, y: 0 }, onB: { x: 87.5, y: 0 } }),
    ).toBeLessThan(EXACT);
  });

  it("[state.distance#corners] two squares on a diagonal are 75·√2 apart corner to corner", () => {
    const result = standDistance(stand(A, SQUARE, 0), stand(B, SQUARE, 100, 100));

    expect(
      offBy(result, { distance: 106.066, onA: { x: 12.5, y: 12.5 }, onB: { x: 87.5, y: 87.5 } }),
    ).toBeLessThan(EXACT);
  });

  it("[state.distance#touching] a square and a round base touching are 0 apart", () => {
    const result = standDistance(stand(A, SQUARE, 0), stand(B, ROUND, 25));

    expect(result.distance).toBeLessThan(EXACT);
  });

  it("[state.distance#turned-rect] a square turned 45° is 50 − 12.5·√2 from (50, 0)", () => {
    const result = standToPoint(stand(A, SQUARE, 0, 0, 450), { x: 50, y: 0 });

    expect(offBy(result, { distance: 32.322, onA: { x: 17.678, y: 0 } })).toBeLessThan(EXACT);
  });

  it("[state.distance#oval] an oval facing east is 32.5 mm from (0, 50) and 50 mm from (80, 0)", () => {
    const a = stand(A, oval(35, 60), 0, 0, 900);

    const north = standToPoint(a, { x: 0, y: 50 });
    const east = standToPoint(a, { x: 80, y: 0 });

    expect(offBy(north, { distance: 32.5, onA: { x: 0, y: 17.5 } })).toBeLessThan(EXACT);
    expect(offBy(east, { distance: 50, onA: { x: 30, y: 0 } })).toBeLessThan(EXACT);
  });

  it("[state.distance#inside] a point inside a square is 0 away and its own closest point", () => {
    const result = standToPoint(stand(A, SQUARE, 0), { x: 5, y: 5 });

    expect(result).toEqual({ distance: 0, onA: { x: 5, y: 5 }, onB: { x: 5, y: 5 } });
  });
});

describe("distance", () => {
  it("is symmetric, with the closest points swapped", () => {
    const a = stand(A, oval(35, 60), 0, 0, 300);
    const b = stand(B, SQUARE, 70, -40, 1200);
    const ab = standDistance(a, b);
    const ba = standDistance(b, a);

    expect(offBy(ab, { distance: ba.distance, onA: ba.onB, onB: ba.onA })).toBeLessThan(EXACT);
  });

  it("puts both closest points of overlapping stands at the midpoint of their centres", () => {
    const result = standDistance(stand(A, SQUARE, 0), stand(B, ROUND, 10, 4));

    expect(result).toEqual({ distance: 0, onA: { x: 5, y: 2 }, onB: { x: 5, y: 2 } });
  });

  it("puts the closest points of overlapping squares at the midpoint, wherever GJK stops", () => {
    const a = stand(A, SQUARE, 0);
    const overlaps = [stand(B, SQUARE, -19), stand(B, SQUARE, -13, 19)];

    expect(overlaps.map((b) => standDistance(a, b))).toEqual([
      { distance: 0, onA: { x: -9.5, y: 0 }, onB: { x: -9.5, y: 0 } },
      { distance: 0, onA: { x: -6.5, y: 9.5 }, onB: { x: -6.5, y: 9.5 } },
    ]);
  });

  it("puts every overlap of two squares on a 1 mm grid at the midpoint of their centres", () => {
    const a = stand(A, SQUARE, 0);
    const misplaced: string[] = [];
    for (let x = -24; x <= 24; x++) {
      for (let y = -24; y <= 24; y++) {
        const { onA, onB } = standDistance(a, stand(B, SQUARE, x, y));
        const midpoint = { x: x / 2, y: y / 2 };
        if (offBy({ distance: 0, onA, onB }, { distance: 0, onA: midpoint, onB: midpoint }) > 0) {
          misplaced.push(`(${x}, ${y})`);
        }
      }
    }

    expect(misplaced).toEqual([]);
  });

  it("puts the closest points of touching squares on their shared edge", () => {
    const result = standDistance(stand(A, SQUARE, 0), stand(B, SQUARE, 25, 10));

    expect(result.distance).toBeLessThan(EXACT);
    expect(result.onA.x).toBeCloseTo(12.5, 6);
    expect(result.onB.x).toBeCloseTo(12.5, 6);
  });

  it("gives a point on the edge of a base as 0 away", () => {
    const result = standToPoint(stand(A, ROUND, 0), { x: 0, y: 12.5 });

    expect(offBy(result, { distance: 0, onA: { x: 0, y: 12.5 } })).toBeLessThan(EXACT);
  });
});

describe("distance against a dense polygon oracle", () => {
  it("matches stand pairs within 0.05 mm, with closest points on each outline", () => {
    const random = seededRandom(79);
    let apart = 0;
    for (let i = 0; i < 300; i++) {
      const [a, b] = randomPair(random);
      const fa = footprint(a);
      const fb = footprint(b);
      const outlineA = dense(fa);
      const outlineB = dense(fb);
      const result = footprintDistance(fa, fb);
      const expected = polygonsDistance(outlineA, outlineB);
      const label = `pair ${i}`;
      expect(Math.abs(result.distance - expected), label).toBeLessThan(0.05);
      if (expected > 0) {
        apart++;
        expectClosestPoints(result, outlineA, outlineB, label);
      }
    }
    expect(apart).toBeGreaterThan(100);
  }, 30_000);

  it("matches points within 0.05 mm, with the closest point on the outline", () => {
    const random = seededRandom(80);
    let outside = 0;
    for (let i = 0; i < 1000; i++) {
      const a = stand(A, randomBase(random), 0, 0, randomInt(random, 0, 3599));
      const point = { x: randomInt(random, -300, 300), y: randomInt(random, -300, 300) };
      const outline = dense(footprint(a));
      const result = pointDistance(footprint(a), point);
      const expected = polygonsDistance(outline, [point]);
      const label = `point ${i}`;
      expect(Math.abs(result.distance - expected), label).toBeLessThan(0.05);
      if (expected > 0) {
        outside++;
        expectClosestPoints(result, outline, [point], label);
      }
    }
    expect(outside).toBeGreaterThan(300);
  }, 30_000);
});

function expectClosestPoints(result: Distance, a: PlanePoint[], b: PlanePoint[], label: string) {
  const between = Math.hypot(result.onA.x - result.onB.x, result.onA.y - result.onB.y);
  expect(Math.abs(between - result.distance), label).toBeLessThan(EXACT);
  expect(boundaryDistance(result.onA, a), label).toBeLessThan(0.05);
  expect(boundaryDistance(result.onB, b), label).toBeLessThan(0.05);
}

/** Two stands placed from overlapping to well apart. */
function randomPair(random: () => number): [Stand, Stand] {
  const a = stand(A, randomBase(random), 0, 0, randomInt(random, 0, 3599));
  const baseB = randomBase(random);
  const reach = (reachOf(a.base) + reachOf(baseB)) / 2;
  const angle = random() * 2 * Math.PI;
  const distance = reach * (0.6 + 1.4 * random());
  const x = Math.round(distance * Math.cos(angle));
  const y = Math.round(distance * Math.sin(angle));
  return [a, stand(B, baseB, x, y, randomInt(random, 0, 3599))];
}

function reachOf(base: Base): number {
  return base.shape === "round" ? base.diameter : Math.max(base.width, base.depth);
}

const SIDES = 512;

/** The footprint as a polygon: rects exactly, curves as an inscribed polygon of SIDES sides. */
function dense(shape: Footprint): PlanePoint[] {
  if (shape.kind === "polygon") {
    return shape.points;
  }
  const { centre } = shape;
  const [a, b, cos, sin] =
    shape.kind === "circle" ? [shape.r, shape.r, 1, 0] : [shape.a, shape.b, shape.cos, shape.sin];
  return Array.from({ length: SIDES }, (_, i) => {
    const t = (2 * Math.PI * i) / SIDES;
    const u = a * Math.cos(t);
    const v = b * Math.sin(t);
    return { x: centre.x + u * cos + v * sin, y: centre.y - u * sin + v * cos };
  });
}

/** Distance between convex polygons (a single point counts as one): 0 when they share area. */
function polygonsDistance(p: PlanePoint[], q: PlanePoint[]): number {
  if (!separated(p, q)) {
    return 0;
  }
  const pToQ = Math.min(...p.map((point) => boundaryDistance(point, q)));
  const qToP = Math.min(...q.map((point) => boundaryDistance(point, p)));
  return Math.min(pToQ, qToP);
}

function boundaryDistance(point: PlanePoint, polygon: PlanePoint[]): number {
  let nearest = Number.POSITIVE_INFINITY;
  let start = polygon.at(-1) ?? point;
  for (const end of polygon) {
    nearest = Math.min(nearest, squaredSegmentDistance(point, start, end));
    start = end;
  }
  return Math.sqrt(nearest);
}

function squaredSegmentDistance(point: PlanePoint, start: PlanePoint, end: PlanePoint): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const squared = dx * dx + dy * dy;
  const t =
    squared === 0
      ? 0
      : Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / squared));
  return (point.x - start.x - t * dx) ** 2 + (point.y - start.y - t * dy) ** 2;
}

/** Separating axis test over both polygons' edge normals. */
function separated(p: PlanePoint[], q: PlanePoint[]): boolean {
  return [...edgeNormals(p), ...edgeNormals(q)].some((normal) => {
    const [pMin, pMax] = project(p, normal);
    const [qMin, qMax] = project(q, normal);
    return pMax < qMin || qMax < pMin;
  });
}

function edgeNormals(points: PlanePoint[]): PlanePoint[] {
  if (points.length < 2) {
    return [];
  }
  return points.map((point, i) => {
    const next = points[(i + 1) % points.length] ?? point;
    return { x: next.y - point.y, y: point.x - next.x };
  });
}

function project(points: PlanePoint[], normal: PlanePoint): [number, number] {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const { x, y } of points) {
    const d = x * normal.x + y * normal.y;
    min = Math.min(min, d);
    max = Math.max(max, d);
  }
  return [min, max];
}
