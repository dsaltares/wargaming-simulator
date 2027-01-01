import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { CommandResult } from "#/commands/command-result.ts";
import type { Base } from "#/model/base.ts";
import { type Footprint, footprint } from "#/model/footprint.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import type { PlanePoint } from "#/model/geometry.ts";
import { footprintsOverlap, standsOverlap } from "#/model/overlap.ts";
import {
  okState,
  standAt as stand,
  tableWith as table,
  tableWithUnits,
  unitId,
  unitOf,
} from "./fixtures.ts";
import { oval, randomBase, randomInt, round, seededRandom } from "./random-stands.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };

/** Adds a one-stand skirmish unit holding `added`. */
function addResult(s0: GameState, added: Stand): CommandResult {
  const unit = unitOf(unitId(99), [added.id]);
  return applyCommand(s0, { type: "unit.add", args: { unit, stands: [added] } });
}

/** The error code of adding each stand, in its own unit, separately to s0, or "added". */
function outcomes(s0: GameState, ...added: Stand[]) {
  return added.map((s) => {
    const result = addResult(s0, s);
    return result.ok ? "added" : result.error.code;
  });
}

describe("overlap scenarios", () => {
  it("[state.overlap#rects] a square touching A is added, one crossing it by 1 mm is not", () => {
    const s0 = table(stand(A, SQUARE, 0));

    expect(outcomes(s0, stand(B, SQUARE, 25), stand(B, SQUARE, 24))).toEqual([
      "added",
      "stand-overlap",
    ]);
  });

  it("[state.overlap#rounds] a round base touching A is added, one crossing it is not", () => {
    const s0 = table(stand(A, ROUND, 0));

    expect(outcomes(s0, stand(B, ROUND, 0, 25), stand(B, ROUND, 0, 24))).toEqual([
      "added",
      "stand-overlap",
    ]);
  });

  it("[state.overlap#rotated-rect] a round base clears the corner of a square turned 45°", () => {
    const s0 = table(stand(A, SQUARE, 0, 0, 450));

    expect(outcomes(s0, stand(B, ROUND, 31), stand(B, ROUND, 29))).toEqual([
      "added",
      "stand-overlap",
    ]);
  });

  it("[state.overlap#oval] a round base clears the long side of an oval facing east", () => {
    const s0 = table(stand(A, { shape: "oval", width: 35, depth: 60 }, 0, 0, 900));

    expect(outcomes(s0, stand(B, ROUND, 43), stand(B, ROUND, 41))).toEqual([
      "added",
      "stand-overlap",
    ]);
  });
});

describe("overlap within a unit", () => {
  it("[state.overlap#same-skirmish] a stand of a skirmish unit stops against another of the same unit", () => {
    const a = stand(A, ROUND, 0);
    const b = stand(B, ROUND, 50);
    const s0 = tableWithUnits({ unit: unitOf(unitId(0), [A, B]), stands: [a, b] });

    const s1 = okState(
      applyCommand(s0, { type: "stand.move", args: { standId: B, to: { x: 24, y: 0 } } }),
    );

    expect(s1.stands[1]?.position).toEqual({ x: 25, y: 0 });
  });
});

describe("overlap", () => {
  it("a stand never overlaps itself", () => {
    const a = stand(A, SQUARE, 0);

    expect(standsOverlap(a, a)).toBe(false);
    expect(standsOverlap(a, { ...a, id: B })).toBe(true);
  });

  it.each<[string, Base, Base, number, number]>([
    ["rects face to face", SQUARE, SQUARE, 25, 0],
    ["rects corner to corner", SQUARE, SQUARE, 25, 25],
    ["rounds", ROUND, ROUND, 0, 25],
    ["a round against a rect side", ROUND, SQUARE, 25, 0],
    ["ovals end to end", oval(20, 300), oval(20, 300), 0, 300],
    ["ovals side to side", oval(300, 20), oval(300, 20), 0, 20],
    ["big rounds", round(300), round(300), 300, 0],
  ])("touching %s never overlap", (_label, baseA, baseB, x, y) => {
    expect(standsOverlap(stand(A, baseA, 0), stand(B, baseB, x, y))).toBe(false);
  });

  it("is the same whichever stand comes first", () => {
    const a = stand(A, SQUARE, 0, 0, 450);
    const b = stand(B, oval(35, 60), 30, 5, 900);

    expect(standsOverlap(a, b)).toBe(standsOverlap(b, a));
  });
});

describe("overlap against a dense polygon oracle", () => {
  it("never overlaps apart shapes, always overlaps shapes crossing by more than 0.1 mm", () => {
    const random = seededRandom(45);
    const apart: { label: string; overlap: boolean }[] = [];
    const crossed: typeof apart = [];
    for (let i = 0; i < 3000; i++) {
      const [a, b] = randomPair(random);
      const fa = footprint(a);
      const fb = footprint(b);
      const outer = crossing(outline(fa, "outer"), outline(fb, "outer"));
      const label = `pair ${i}`;
      if (outer < 0) {
        apart.push({ label: `apart by ${-outer}: ${label}`, overlap: footprintsOverlap(fa, fb) });
        continue;
      }
      const inner = crossing(outline(fa, "inner"), outline(fb, "inner"));
      if (inner > 0.1) {
        crossed.push({
          label: `crossing by ${inner}: ${label}`,
          overlap: footprintsOverlap(fa, fb),
        });
      }
    }
    expect(apart.length).toBeGreaterThan(300);
    expect(crossed.length).toBeGreaterThan(300);
    expect(apart.filter(({ overlap }) => overlap)).toEqual([]);
    expect(crossed.filter(({ overlap }) => !overlap)).toEqual([]);
  }, 30_000);
});

/** Two stands placed so that many pairs are near touching. */
function randomPair(random: () => number): [Stand, Stand] {
  const a = stand(A, randomBase(random), 0, 0, randomInt(random, 0, 3599));
  const baseB = randomBase(random);
  const reach = (reachOf(a.base) + reachOf(baseB)) / 2;
  const angle = random() * 2 * Math.PI;
  const distance = reach * (0.6 + 0.6 * random());
  const x = Math.round(distance * Math.cos(angle));
  const y = Math.round(distance * Math.sin(angle));
  return [a, stand(B, baseB, x, y, randomInt(random, 0, 3599))];
}

function reachOf(base: Base): number {
  return base.shape === "round" ? base.diameter : Math.max(base.width, base.depth);
}

const SIDES = 128;

/**
 * The footprint as a polygon: rects exactly; curves as a polygon inscribed in them ("inner") or
 * circumscribed about them ("outer"), so the true shape lies between the two.
 */
function outline(shape: Footprint, side: "inner" | "outer"): PlanePoint[] {
  if (shape.kind === "polygon") {
    return shape.points;
  }
  const grow = side === "outer" ? 1 / Math.cos(Math.PI / SIDES) : 1;
  const { centre } = shape;
  const [a, b, cos, sin] =
    shape.kind === "circle" ? [shape.r, shape.r, 1, 0] : [shape.a, shape.b, shape.cos, shape.sin];
  return Array.from({ length: SIDES }, (_, i) => {
    const t = (2 * Math.PI * i) / SIDES;
    const u = grow * a * Math.cos(t);
    const v = grow * b * Math.sin(t);
    return { x: centre.x + u * cos + v * sin, y: centre.y - u * sin + v * cos };
  });
}

/**
 * How far two convex polygons cross: the smallest overlap of their projections over every edge
 * normal, which is the penetration depth when they cross and negative when they are apart.
 */
function crossing(p: PlanePoint[], q: PlanePoint[]): number {
  let least = Number.POSITIVE_INFINITY;
  for (const normal of [...edgeNormals(p), ...edgeNormals(q)]) {
    const [pMin, pMax] = project(p, normal);
    const [qMin, qMax] = project(q, normal);
    least = Math.min(least, Math.min(pMax - qMin, qMax - pMin));
  }
  return least;
}

function edgeNormals(points: PlanePoint[]): PlanePoint[] {
  return points.map((point, i) => {
    const next = points[(i + 1) % points.length] ?? point;
    const dx = next.x - point.x;
    const dy = next.y - point.y;
    const length = Math.hypot(dx, dy);
    return { x: dy / length, y: -dx / length };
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
