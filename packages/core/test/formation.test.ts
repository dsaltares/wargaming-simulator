import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Base } from "#/model/base.ts";
import {
  checkCloseOrder,
  closeOrderUnitHolding,
  layoutCloseOrder,
  slotCentres,
  unitCentre,
  unitFacing,
} from "#/model/formation.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { blocks, overlapsAnother } from "#/model/overlap.ts";
import type { Formation } from "#/model/unit.ts";
import {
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

function regiment() {
  const state = regimentOfSeven();
  const [unit] = state.units;
  if (unit === undefined) {
    throw new Error("the regiment has no unit");
  }
  return { state, unit };
}

describe("close order", () => {
  it("[state.close-order#layout] puts S1 to S7 in three files, S7 alone in the rear rank", () => {
    expect(slotCentres({ x: 0, y: 0 }, 0, SQUARE, 3, 7)).toEqual([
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
      slotCentres({ x: 0, y: 0 }, 0, SQUARE, 3, 7),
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

  it("[state.close-order#mixed-decode] rejects mixed bases at units.0.formation", () => {
    const state = tableWithUnits({
      unit: unitOf(UNIT, [A, B], TWO_FILES),
      stands: [stand(A, SQUARE, 0), stand(B, SQUARE, 25)],
    });
    const text = jsonWith(
      state,
      '"width":25,"depth":25},"position":{"x":25',
      '"width":20,"depth":20},"position":{"x":25',
    );

    expect(decodeError(text)).toMatchObject({ code: "invalid-shape", path: "units.0.formation" });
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

describe("slot centres", () => {
  it("[state.slot-centre#east] puts B and C at (0, -40) and (-20, 0) facing east", () => {
    expect(slotCentres({ x: 0, y: 0 }, 900, WIDE, 2, 3)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: -40 },
      { x: -20, y: 0 },
    ]);
  });

  it("[state.slot-centre#rounded] puts B at (18, -18) facing 450", () => {
    expect(slotCentres({ x: 0, y: 0 }, 450, SQUARE, 2, 2)[1]).toEqual({ x: 18, y: -18 });
  });

  it("uses a round base's diameter for the slot's width and depth", () => {
    const round: Base = { shape: "round", diameter: 30 };

    expect(slotCentres({ x: 10, y: 10 }, 0, round, 1, 2)).toEqual([
      { x: 10, y: 10 },
      { x: 10, y: -20 },
    ]);
  });

  it("stores -0 as 0", () => {
    const [slot] = slotCentres({ x: 0, y: 0 }, 1800, SQUARE, 2, 1);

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

  it("uses only the files in use for a short close-order unit, unrounded", () => {
    const unit = unitOf(UNIT, [A, B], { type: "close-order", files: 5 });
    const stands = slotCentres({ x: 0, y: 0 }, 450, SQUARE, 5, 2).map(({ x, y }, i) =>
      stand([A, B][i] ?? A, SQUARE, x, y, 450),
    );
    const centre = unitCentre(unit, stands);

    expect(centre.x).toBeCloseTo(8.839, 3);
    expect(centre.y).toBeCloseTo(-8.839, 3);
  });
});

describe("layoutCloseOrder", () => {
  it("re-seats every stand from slot 0, at slot 0's facing", () => {
    const unit = unitOf(UNIT, [A, B, C], TWO_FILES);
    const state = tableWithUnits({
      unit,
      stands: [stand(A, SQUARE, 100, 0, 900), stand(B, SQUARE, 0, 0), stand(C, SQUARE, 0, 300)],
    });

    const laidOut = layoutCloseOrder(state, unit);

    expect(laidOut.stands.map(({ position, facing }) => ({ ...position, facing }))).toEqual([
      { x: 100, y: 0, facing: 900 },
      { x: 100, y: -25, facing: 900 },
      { x: 75, y: 0, facing: 900 },
    ]);
    expect(checkCloseOrder(unit, laidOut.stands)).toBeUndefined();
  });

  it("leaves a skirmish unit as it is", () => {
    const state = tableWith(stand(A, SQUARE, 0), stand(B, SQUARE, 100));
    const [unit] = state.units;

    expect(unit && layoutCloseOrder(state, unit)).toBe(state);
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
