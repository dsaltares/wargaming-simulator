import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Base } from "#/model/base.ts";
import {
  checkCloseOrder,
  closeOrderLayout,
  closeOrderMisfit,
  closeOrderUnitHolding,
  laidOutInCloseOrder,
  packBlocks,
  slotSize,
  slotSpan,
  unitCentre,
  unitFacing,
} from "#/model/formation.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import type { Point } from "#/model/geometry.ts";
import { blocks, overlapsAnother } from "#/model/overlap.ts";
import type { Formation } from "#/model/unit.ts";
import {
  gapUnit,
  MIXED_IDS,
  monsterUnit,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  standAt as stand,
  tableWith,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const UNIT = "UUUUUUUUUUUUUUUUUUUUU";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const SMALL: Base = { shape: "rect", width: 20, depth: 20 };
const WIDE: Base = { shape: "rect", width: 40, depth: 20 };
const BIG: Base = { shape: "rect", width: 40, depth: 40 };
const SLOT_20 = { w: 20, d: 20 };
const TWO_FILES: Formation = { type: "close-order", files: 2 };

function decodeError(text: string) {
  const result = decodeJson(GameStateSchema, text);
  return result.ok ? undefined : result.error;
}

/** The game state's JSON with `from` replaced by `to`; fails the test if `from` is not in it once. */
function jsonWith(state: GameState, from: string, to: string): string {
  const text = encodeJson(GameStateSchema, state);
  if (text.split(from).length !== 2) {
    throw new Error(`${from} is not in the state exactly once`);
  }
  return text.replace(from, to);
}

/** The centres of stands on `bases`, in order, laid out with the first at `first`. */
function layout(first: Point, facing: number, bases: Base[], files: number): Point[] {
  const members = bases.map((base, i) => stand(`S${i}`, base, first.x, first.y, facing));
  return closeOrderLayout(first, facing, members, files);
}

function onlyUnit(state: GameState) {
  const [unit] = state.units;
  if (unit === undefined) {
    throw new Error("the state has no unit");
  }
  return unit;
}

function regiment() {
  const state = regimentOfSeven();
  return { state, unit: onlyUnit(state) };
}

describe("close order", () => {
  it("[state.close-order#layout] puts S1 to S7 in three files, S7 alone in the rear rank", () => {
    expect(layout({ x: 0, y: 0 }, 0, Array(7).fill(SQUARE), 3)).toEqual([
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 50, y: 0 },
      { x: 0, y: -25 },
      { x: 25, y: -25 },
      { x: 50, y: -25 },
      { x: 0, y: -50 },
    ]);
  });

  it("[state.close-order#layout] the shared regiment fixture holds its stands at those slots", () => {
    const { state } = regiment();

    expect(state.stands.map(({ id }) => id)).toEqual(REGIMENT_STAND_IDS);
    expect(state.stands.map(({ position }) => position)).toEqual(
      layout({ x: 0, y: 0 }, 0, Array(7).fill(SQUARE), 3),
    );
    expect(decodeJson(GameStateSchema, encodeJson(GameStateSchema, state))).toEqual({
      ok: true,
      value: state,
    });
  });

  it("[state.close-order#decode] rejects S2 at (26, 0) at stands.1.position", () => {
    const text = jsonWith(
      regimentOfSeven(),
      '"position":{"x":25,"y":0}',
      '"position":{"x":26,"y":0}',
    );

    expect(decodeError(text)).toMatchObject({ code: "invalid-shape", path: "stands.1.position" });
  });

  it("rejects a stand turned away from slot 0's facing at its facing", () => {
    const state = regimentOfSeven();
    const text = jsonWith(
      state,
      '"position":{"x":0,"y":-50},"facing":0',
      '"position":{"x":0,"y":-50},"facing":10',
    );

    expect(decodeError(text)).toMatchObject({ code: "invalid-shape", path: "stands.6.facing" });
  });

  it("[state.close-order#mixed-decode] rejects a 30 mm base among 25 mm slots at units.0.formation", () => {
    const state = tableWithUnits({
      unit: unitOf(UNIT, [A, B], TWO_FILES),
      stands: [stand(A, SQUARE, 0), stand(B, SQUARE, 25)],
    });
    const text = jsonWith(
      state,
      '"width":25,"depth":25},"position":{"x":25',
      '"width":30,"depth":30},"position":{"x":28',
    );

    expect(decodeError(text)).toMatchObject({ code: "invalid-shape", path: "units.0.formation" });
  });

  it("[state.close-order#smaller] centres a round 20 mm stand in the third 25 mm slot", () => {
    const round: Base = { shape: "round", diameter: 20 };

    expect(layout({ x: 0, y: 0 }, 0, [SQUARE, SQUARE, round], 3)[2]).toEqual({ x: 50, y: 0 });
  });

  it("does not judge skirmish units by slots", () => {
    const state = tableWith(stand(A, SQUARE, 0), stand(B, SMALL, 26, 3, 900));

    expect(decodeJson(GameStateSchema, encodeJson(GameStateSchema, state)).ok).toBe(true);
  });

  it("checkCloseOrder names the first stand off its slot", () => {
    const unit = unitOf(UNIT, [A, B, C], TWO_FILES);
    const stands = [stand(A, SQUARE, 0), stand(B, SQUARE, 25), stand(C, SQUARE, 1, -25)];

    expect(checkCloseOrder(unit, stands)).toEqual({
      code: "formation-mismatch",
      standId: C,
      field: "position",
    });
    expect(checkCloseOrder(unit, stands.slice(0, 2))).toBeUndefined();
  });
});

describe("slot size and span", () => {
  it("[state.slot-size#most-common] picks 20 × 20 mm, three footprints against one", () => {
    const round: Base = { shape: "round", diameter: 20 };
    const bases = [BIG, SMALL, SMALL, round];

    expect(slotSize(bases.map((base) => ({ base })))).toEqual({ w: 20, d: 20 });
  });

  it("[state.slot-size#tie] gives a tie to the first stand's footprint", () => {
    expect(slotSize([{ base: SMALL }, { base: BIG }])).toEqual({ w: 20, d: 20 });
    expect(slotSize([{ base: BIG }, { base: SMALL }])).toEqual({ w: 40, d: 40 });
  });

  it("[state.slot-span#spans] gives 2 × 2, 1 × 2, 1 × 1, 1 × 2, 2 × 2, and no span for 30 mm", () => {
    const bases: Base[] = [
      BIG,
      { shape: "rect", width: 20, depth: 40 },
      { shape: "round", diameter: 15 },
      { shape: "oval", width: 20, depth: 40 },
      { shape: "round", diameter: 40 },
      { shape: "rect", width: 30, depth: 30 },
    ];

    expect(bases.map((base) => slotSpan(base, SLOT_20))).toEqual([
      { files: 2, ranks: 2 },
      { files: 1, ranks: 2 },
      { files: 1, ranks: 1 },
      { files: 1, ranks: 2 },
      { files: 2, ranks: 2 },
      undefined,
    ]);
  });

  it("closeOrderMisfit checks the slot fit, and with files also the width", () => {
    const members = [stand(A, SMALL, 0), stand(B, BIG, 100)];
    const misfit = [stand(A, SQUARE, 0), stand(B, { shape: "rect", width: 30, depth: 30 }, 100)];

    expect(closeOrderMisfit(members)).toBe(false);
    expect(closeOrderMisfit(members, 2)).toBe(false);
    expect(closeOrderMisfit(members, 1)).toBe(true);
    expect(closeOrderMisfit(misfit)).toBe(true);
    expect(closeOrderMisfit([])).toBe(false);
  });
});

describe("packing", () => {
  it("[state.packing#monster] puts A, M, B, C and D at (0, 0), (30, -10), (0, -20), (0, -40), (20, -40)", () => {
    const state = monsterUnit();
    const members = state.stands;

    expect(members.map(({ id }) => id)).toEqual([
      MIXED_IDS.a,
      MIXED_IDS.m,
      MIXED_IDS.b,
      MIXED_IDS.c,
      MIXED_IDS.d,
    ]);
    expect(closeOrderLayout({ x: 0, y: 0 }, 0, members, 3)).toEqual([
      { x: 0, y: 0 },
      { x: 30, y: -10 },
      { x: 0, y: -20 },
      { x: 0, y: -40 },
      { x: 20, y: -40 },
    ]);
    expect(checkCloseOrder(onlyUnit(state), members)).toBeUndefined();
  });

  it("[state.packing#gap] puts M at (10, -30) and leaves slot 1 empty", () => {
    const members = gapUnit().stands;

    expect(closeOrderLayout({ x: 0, y: 0 }, 0, members, 2)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: -30 },
    ]);
    expect(
      packBlocks(
        [
          { files: 1, ranks: 1 },
          { files: 2, ranks: 2 },
        ],
        2,
      ),
    ).toEqual([0, 2]);
  });

  it("[state.packing#decode] decodes the monster unit's table", () => {
    const state = monsterUnit();

    expect(decodeJson(GameStateSchema, encodeJson(GameStateSchema, state))).toEqual({
      ok: true,
      value: state,
    });
  });

  it("packs one-slot stands in slot order", () => {
    expect(packBlocks(Array(5).fill({ files: 1, ranks: 1 }), 2)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("slot centres", () => {
  it("[state.slot-centre#east] puts B and C at (0, -40) and (-20, 0) facing east", () => {
    expect(layout({ x: 0, y: 0 }, 900, [WIDE, WIDE, WIDE], 2)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: -40 },
      { x: -20, y: 0 },
    ]);
  });

  it("[state.slot-centre#rounded] puts B at (17.7, -17.7) facing 450", () => {
    expect(layout({ x: 0, y: 0 }, 450, [SQUARE, SQUARE], 2)[1]).toEqual({ x: 17.7, y: -17.7 });
  });

  it("[state.slot-centre#flush] puts a 50 × 25 mm B at (12.5, -25), behind A and C", () => {
    const Long: Base = { shape: "rect", width: 50, depth: 25 };

    expect(layout({ x: 0, y: 0 }, 0, [SQUARE, Long, SQUARE], 2)).toEqual([
      { x: 0, y: 0 },
      { x: 12.5, y: -25 },
      { x: 25, y: 0 },
    ]);
  });

  it("[state.slot-centre#block-first] lays A and B out from P₀ (0, 0) behind M at (10, -10)", () => {
    expect(layout({ x: 10, y: -10 }, 0, [BIG, SMALL, SMALL], 3)).toEqual([
      { x: 10, y: -10 },
      { x: 40, y: 0 },
      { x: 40, y: -20 },
    ]);
  });

  it("uses a round base's diameter for the slot's width and depth", () => {
    const round: Base = { shape: "round", diameter: 30 };

    expect(layout({ x: 10, y: 10 }, 0, [round, round], 1)).toEqual([
      { x: 10, y: 10 },
      { x: 10, y: -20 },
    ]);
  });

  it("stores -0 as 0", () => {
    const [slot] = layout({ x: 0, y: 0 }, 1800, [SQUARE], 2);

    expect(Object.is(slot?.x, 0) && Object.is(slot?.y, 0)).toBe(true);
  });
});

describe("unit centre and facing", () => {
  it("[state.unit-centre#close-order] centres the 7-stand regiment at (25, -25)", () => {
    const { state, unit } = regiment();

    expect(unitCentre(unit, state.stands)).toEqual({ x: 25, y: -25 });
    expect(unitFacing(unit, state.stands)).toBe(0);
  });

  it("[state.unit-centre#skirmish] centres a skirmish unit at (40, 10), facing 900", () => {
    const unit = unitOf(UNIT, [A, B, C]);
    const stands = [stand(A, SQUARE, 0, 0, 900), stand(B, SQUARE, 40), stand(C, SQUARE, 80, 30)];

    expect(unitCentre(unit, stands)).toEqual({ x: 40, y: 10 });
    expect(unitFacing(unit, stands)).toBe(900);
  });

  it("[state.unit-centre#mixed] centres the gap unit at (10, -20), covering 2 files and 3 ranks", () => {
    const state = gapUnit();

    expect(unitCentre(onlyUnit(state), state.stands)).toEqual({ x: 10, y: -20 });
  });

  it("uses only the files in use for a short close-order unit, unrounded", () => {
    const unit = unitOf(UNIT, [A, B], { type: "close-order", files: 5 });
    const stands = layout({ x: 0, y: 0 }, 450, [SQUARE, SQUARE], 5).map(({ x, y }, i) =>
      stand([A, B][i] ?? A, SQUARE, x, y, 450),
    );
    const centre = unitCentre(unit, stands);

    expect(centre.x).toBeCloseTo(8.839, 3);
    expect(centre.y).toBeCloseTo(-8.839, 3);
  });
});

describe("laidOutInCloseOrder", () => {
  it("re-seats every stand from slot 0, at slot 0's facing", () => {
    const unit = unitOf(UNIT, [A, B, C], TWO_FILES);
    const stands = [
      stand(A, SQUARE, 100, 0, 900),
      stand(B, SQUARE, 0, 0),
      stand(C, SQUARE, 0, 300),
    ];

    const laidOut = laidOutInCloseOrder(stands, 2);

    expect(laidOut.map(({ position, facing }) => ({ ...position, facing }))).toEqual([
      { x: 100, y: 0, facing: 900 },
      { x: 100, y: -25, facing: 900 },
      { x: 75, y: 0, facing: 900 },
    ]);
    expect(checkCloseOrder(unit, laidOut)).toBeUndefined();
  });
});

describe("held in close order", () => {
  it("holds the stands of a close-order unit of two or more", () => {
    const { state } = regiment();

    expect(closeOrderUnitHolding(state, REGIMENT_STAND_IDS[4] ?? "")).toBe(state.units[0]);
  });

  it("does not hold a one-stand close-order unit's stand, nor a skirmish unit's", () => {
    const single = tableWithUnits({
      unit: unitOf(UNIT, [A], { type: "close-order", files: 1 }),
      stands: [stand(A, SQUARE, 0)],
    });

    expect(closeOrderUnitHolding(single, A)).toBeUndefined();
    expect(closeOrderUnitHolding(tableWith(stand(A, SQUARE, 0)), A)).toBeUndefined();
  });
});

describe("blocks", () => {
  // Slot 1 of a block turned 45°, rounded to (14, -14), crosses slot 0 by about 0.2 mm.
  const turned = () =>
    tableWithUnits(
      {
        unit: unitOf(UNIT, [A, B], TWO_FILES),
        stands: [stand(A, SMALL, 0, 0, 450), stand(B, SMALL, 14, -14, 450)],
      },
      { unit: unitOf(C.replace(/C/g, "D"), [C]), stands: [stand(C, SMALL, 14, -14)] },
    );

  it("never counts stands of one close-order unit against each other", () => {
    const state = turned();
    const [a, b, c] = state.stands;
    if (a === undefined || b === undefined || c === undefined) {
      throw new Error("missing stand");
    }

    expect(blocks(a, b, state)).toBe(false);
    expect(blocks(b, c, state)).toBe(true);
    expect(blocks(a, a, state)).toBe(false);
    expect(overlapsAnother(a, [b], state)).toBe(false);
    expect(overlapsAnother(c, [b], state)).toBe(true);
  });
});
