import { describe, expect, it } from "vitest";
import type { Base } from "#/model/base.ts";
import { contactEdges, findSnap } from "#/model/contact.ts";
import type { GameState } from "#/model/game-state.ts";
import type { PlanePoint } from "#/model/geometry.ts";
import { turnedAndMoved } from "#/model/placement.ts";
import {
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitId,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const D = "DDDDDDDDDDDDDDDDDDDDD";
const RECT_40: Base = { shape: "rect", width: 40, depth: 20 };
const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_25: Base = { shape: "round", diameter: 25 };

/** Rounds away the trig table's last-decimal noise; `+ 0` turns -0 into 0. */
function round(value: number): number {
  return Math.round(value * 1e6) / 1e6 + 0;
}

function roundPoint({ x, y }: PlanePoint): [number, number] {
  return [round(x), round(y)];
}

/** `A` at (0, 0) facing 0 and `B` at `b` facing `facing`, both 40 × 20 mm, each its own unit. */
function frontToFront(b: PlanePoint = { x: 0, y: 50 }, facing = 1800): GameState {
  return tableWith(standAt(A, RECT_40, 0, 0), standAt(B, RECT_40, b.x, b.y, facing));
}

/** Where the snap puts the listed units' stands, as the command applies it. */
function snapped(game: GameState, unitIds: string[], delta: PlanePoint) {
  const snap = findSnap(game, unitIds, { x: delta.x, y: delta.y });
  if (snap === null) {
    throw new Error("expected a snap");
  }
  return turnedAndMoved(game, unitIds, { about: snap.about, by: snap.turn }, snap.by);
}

describe("contact edges", () => {
  it("[snap.edges#regiment] a close-order unit's edges are its frame's sides", () => {
    const game = regimentOfSeven();
    const [regiment] = game.units;
    if (regiment === undefined) {
      throw new Error("no regiment");
    }

    expect(
      contactEdges(regiment, game.stands).map(({ a, b, outward }) => ({
        a: roundPoint(a),
        b: roundPoint(b),
        outward,
      })),
    ).toEqual([
      { a: [-12.5, 12.5], b: [62.5, 12.5], outward: 0 },
      { a: [62.5, 12.5], b: [62.5, -62.5], outward: 900 },
      { a: [62.5, -62.5], b: [-12.5, -62.5], outward: 1800 },
      { a: [-12.5, -62.5], b: [-12.5, 12.5], outward: 2700 },
    ]);
  });

  it("[snap.edges#round] a skirmish unit's round and oval stands have no edges", () => {
    const game = tableWithUnits({
      unit: unitOf(unitId(0), [A, B, C]),
      stands: [
        standAt(A, ROUND_25, 0, 0),
        standAt(B, { shape: "oval", width: 30, depth: 20 }, 50, 0),
        standAt(C, SQUARE_25, 100, 0, 900),
      ],
    });
    const [unit] = game.units;
    if (unit === undefined) {
      throw new Error("no unit");
    }

    expect(contactEdges(unit, game.stands).map(({ outward }) => outward)).toEqual([
      900, 1800, 2700, 0,
    ]);
  });
});

describe("findSnap", () => {
  it("[snap.contact#front] snaps the front edge onto the other front edge", () => {
    const game = frontToFront();

    expect(findSnap(game, [unitId(0)], { x: 2, y: 27 })).toEqual({
      turn: 0,
      about: { x: 0, y: 10 },
      by: { x: 0, y: 30 },
      contact: { from: { x: 20, y: 40 }, to: { x: -20, y: 40 } },
    });
  });

  it("[snap.contact#too-far] more than 5 mm short doesn't snap", () => {
    expect(findSnap(frontToFront(), [unitId(0)], { x: 2, y: 24 })).toBeNull();
  });

  it("[snap.contact#side] snaps side to side with the fronts in line", () => {
    const game = tableWith(standAt(B, RECT_40, 0, 0), standAt(A, RECT_40, 200, 0));

    expect(findSnap(game, [unitId(1)], { x: -157, y: 3 })?.by).toEqual({ x: -160, y: 0 });
  });

  it("[snap.contact#back] snaps rear edge to rear edge", () => {
    const game = tableWith(standAt(B, RECT_40, 0, 0), standAt(A, RECT_40, 0, -200, 1800));

    expect(findSnap(game, [unitId(1)], { x: 2, y: 177 })?.by).toEqual({ x: 0, y: 180 });
  });

  it("[snap.contact#turn] squares up a unit 3° off, about the dragged edge's start midpoint", () => {
    const game = frontToFront({ x: 0, y: 50 }, 1830);
    const snap = findSnap(game, [unitId(0)], { x: 1, y: 27 });
    const [stand] = snapped(game, [unitId(0)], { x: 1, y: 27 });

    expect(snap?.turn).toBe(30);
    expect(snap?.about).toEqual({ x: 0, y: 10 });
    expect(stand?.facing).toBe(30);
    expect(stand?.position.x).toBeCloseTo(-1, 0);
    expect(stand?.position.y).toBeCloseTo(30, 0);
  });

  it("[snap.contact#too-steep] more than 5° off doesn't snap", () => {
    expect(findSnap(frontToFront({ x: 0, y: 50 }, 1860), [unitId(0)], { x: 0, y: 25 })).toBeNull();
  });

  it("[snap.contact#turn] turns the other way too", () => {
    const snap = findSnap(frontToFront({ x: 0, y: 50 }, 1770), [unitId(0)], { x: 0, y: 27 });

    expect(snap?.turn).toBe(-30);
  });

  it("[snap.choice#nearest] the nearer edge wins", () => {
    const game = tableWith(
      standAt(A, RECT_40, 0, 0),
      standAt(B, RECT_40, 0, 50, 1800),
      standAt(C, RECT_40, 46, 27),
    );

    expect(findSnap(game, [unitId(0)], { x: 2, y: 27 })?.by).toEqual({ x: 0, y: 30 });
  });

  it("[snap.choice#blocked] a snap onto another stand is skipped", () => {
    const game = tableWith(
      standAt(A, RECT_40, 0, 0),
      standAt(B, RECT_40, 0, 50, 1800),
      standAt(D, ROUND_25, -32, 25),
    );

    expect(findSnap(game, [unitId(0)], { x: 2, y: 27 })).toBeNull();
  });

  it("[snap.choice#no-overlap] edges that share no stretch don't snap", () => {
    expect(findSnap(frontToFront({ x: 100, y: 50 }), [unitId(0)], { x: 2, y: 27 })).toBeNull();
  });

  it("[snap.choice#blocked] a snap that would leave a stand off the table is skipped", () => {
    const wide: Base = { shape: "rect", width: 60, depth: 20 };
    const game = tableWith(standAt(A, wide, 800, 0), standAt(B, RECT_40, 887, 50, 1800));

    expect(findSnap(game, [unitId(0)], { x: 84, y: 27 })).toBeNull();
  });

  it("[snap.edges#regiment] a regiment snaps by its frame's side", () => {
    const regiment = regimentOfSeven();
    const game = {
      ...regiment,
      stands: [...regiment.stands, standAt(B, SQUARE_25, 100, 0)],
      units: [...regiment.units, unitOf(unitId(1), [B])],
    };

    expect(findSnap(game, [REGIMENT_UNIT_ID], { x: 22, y: 0 })?.by).toEqual({ x: 25, y: 0 });
  });
});

/** `snap.straight#column`: `B` at `b` facing `facing`, and `A` at (0, -100) facing 0, both 40 × 20 mm. */
function column(b: PlanePoint = { x: 0, y: 0 }, facing = 0): GameState {
  return tableWith(standAt(B, RECT_40, b.x, b.y, facing), standAt(A, RECT_40, 0, -100));
}

describe("findSnap along a straight drag's line", () => {
  it("[snap.straight#column] closes the gap along the line onto the rear edge ahead", () => {
    expect(findSnap(column(), [unitId(1)], { x: 0, y: 77 }, { axis: 0 })).toEqual({
      turn: 0,
      about: { x: 0, y: -90 },
      by: { x: 0, y: 80 },
      contact: { from: { x: 20, y: -10 }, to: { x: -20, y: -10 } },
    });
  });

  it("[snap.straight#column] snaps backwards along the line too", () => {
    const game = tableWith(standAt(B, RECT_40, 0, -100), standAt(A, RECT_40, 0, 0));

    expect(findSnap(game, [unitId(1)], { x: 0, y: -77 }, { axis: 0 })?.by).toEqual({
      x: 0,
      y: -80,
    });
  });

  it("[snap.straight#no-slide] doesn't slide along the edge to line up", () => {
    const game = column({ x: 2, y: 0 });

    expect(findSnap(game, [unitId(1)], { x: 0, y: 77 })?.by).toEqual({ x: 2, y: 80 });
    expect(findSnap(game, [unitId(1)], { x: 0, y: 77 }, { axis: 0 })?.by).toEqual({ x: 0, y: 80 });
  });

  it("[snap.straight#no-turn] doesn't turn to square up", () => {
    const game = column({ x: 0, y: 0 }, 30);

    expect(findSnap(game, [unitId(1)], { x: 0, y: 77 })?.turn).toBe(30);
    expect(findSnap(game, [unitId(1)], { x: 0, y: 77 }, { axis: 0 })).toBeNull();
  });

  it("[snap.straight#column] ignores edges that don't face along the line", () => {
    const game = tableWith(standAt(B, RECT_40, 0, 0), standAt(A, RECT_40, -43, 3));

    expect(findSnap(game, [unitId(1)], { x: 0, y: 0 })?.by).toEqual({ x: 3, y: -3 });
    expect(findSnap(game, [unitId(1)], { x: 0, y: 0 }, { axis: 0 })).toBeNull();
  });
});
