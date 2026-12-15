import { describe, expect, it } from "vitest";
import type { Base } from "../src/model/base.ts";
import { type Footprint, footprint } from "../src/model/footprint.ts";
import type { PlanePoint } from "../src/model/geometry.ts";
import { standAt } from "./states.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const RECT_40_20: Base = { shape: "rect", width: 40, depth: 20 };
const TOLERANCE = 1e-9;

function polygon(shape: Footprint): PlanePoint[] {
  if (shape.kind !== "polygon") {
    throw new Error(`expected a polygon, got ${shape.kind}`);
  }
  return shape.points;
}

function expectSamePoints(actual: PlanePoint[], expected: [number, number][]) {
  expect(actual).toHaveLength(expected.length);
  for (const [x, y] of expected) {
    const near = actual.filter(
      (p) => Math.abs(p.x - x) <= TOLERANCE && Math.abs(p.y - y) <= TOLERANCE,
    );
    expect(near, `corner (${x}, ${y})`).toHaveLength(1);
  }
}

function frontMidpoint(points: PlanePoint[]): PlanePoint {
  const [, , frontRight, frontLeft] = points;
  if (frontRight === undefined || frontLeft === undefined) {
    throw new Error("a rect has four corners");
  }
  return { x: (frontRight.x + frontLeft.x) / 2, y: (frontRight.y + frontLeft.y) / 2 };
}

/** Points around an ellipse footprint, from its own parameters, independent of the clamp maths. */
function ellipseOutline(shape: Footprint, samples = 3600): PlanePoint[] {
  if (shape.kind !== "ellipse") {
    throw new Error(`expected an ellipse, got ${shape.kind}`);
  }
  return Array.from({ length: samples }, (_, i) => {
    const t = (2 * Math.PI * i) / samples;
    const u = shape.a * Math.cos(t);
    const v = shape.b * Math.sin(t);
    return {
      x: shape.centre.x + u * shape.cos + v * shape.sin,
      y: shape.centre.y - u * shape.sin + v * shape.cos,
    };
  });
}

describe("footprint", () => {
  it("[state.footprint#north] a 40 × 20 rect facing 0 has its front edge to the north", () => {
    const points = polygon(footprint(standAt(A, RECT_40_20, 0, 0, 0)));

    expectSamePoints(points, [
      [-20, -10],
      [20, -10],
      [20, 10],
      [-20, 10],
    ]);
    const front = frontMidpoint(points);
    expect(front.x).toBeCloseTo(0, 9);
    expect(front.y).toBeCloseTo(10, 9);
  });

  it("[state.footprint#east] a 40 × 20 rect facing 900 has its front edge to the east", () => {
    const points = polygon(footprint(standAt(A, RECT_40_20, 0, 0, 900)));

    expectSamePoints(points, [
      [-10, -20],
      [10, -20],
      [10, 20],
      [-10, 20],
    ]);
    const front = frontMidpoint(points);
    expect(front.x).toBeCloseTo(10, 9);
    expect(front.y).toBeCloseTo(0, 9);
  });

  it("[state.footprint#oval] a 35 × 60 oval facing 900 reaches ±30 along x and ±17.5 along y", () => {
    const outline = ellipseOutline(
      footprint(standAt(A, { shape: "oval", width: 35, depth: 60 }, 0, 0, 900)),
    );
    const xs = outline.map(({ x }) => x);
    const ys = outline.map(({ y }) => y);

    expect(Math.min(...xs)).toBeCloseTo(-30, 9);
    expect(Math.max(...xs)).toBeCloseTo(30, 9);
    expect(Math.min(...ys)).toBeCloseTo(-17.5, 9);
    expect(Math.max(...ys)).toBeCloseTo(17.5, 9);
  });

  it("is centred on the stand's position", () => {
    const round = footprint(standAt(A, { shape: "round", diameter: 25 }, 100, -50));

    expect(round).toEqual({ kind: "circle", centre: { x: 100, y: -50 }, r: 12.5 });
  });
});
