import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import type { Base } from "#/model/base.ts";
import { unitCentre } from "#/model/formation.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import type { Face, Formation, Unit } from "#/model/unit.ts";
import {
  MIXED_IDS,
  MIXED_UNIT_ID,
  monsterUnit,
  okState,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  rejectedCode,
  standAt as stand,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const X = "XXXXXXXXXXXXXXXXXXXXX";
const SKINKS = "SkinksXXXXXXXXXXXXXXX";
const BLOCKER = "BlockerXXXXXXXXXXXXXX";
const UNKNOWN = "UnknownXXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };
const SKIRMISH: Formation = { type: "skirmish", chain: 25, spread: 229 };

function closeOrder(files: number): Formation {
  return { type: "close-order", files };
}

function reform(unitId: string, formation: Formation, face: Face, stagger?: number): Command {
  return {
    type: "unit.reform",
    args:
      stagger === undefined ? { unitId, formation, face } : { unitId, formation, face, stagger },
  };
}

function positions(state: GameState): [number, number][] {
  return state.stands.map(({ position }) => [position.x, position.y]);
}

function facings(state: GameState): number[] {
  return state.stands.map(({ facing }) => facing);
}

function reformRegiment(formation: Formation, face: Face, stagger?: number): GameState {
  return okState(
    applyCommand(regimentOfSeven(), reform(REGIMENT_UNIT_ID, formation, face, stagger)),
  );
}

// The skirmish unit of `state.coherency#in`.
function chainOfThree(): GameState {
  const stands = [0, 40, 80].map((x, i) => stand(`C${i}`.padEnd(21, "X"), ROUND, x));
  return tableWithUnits({
    unit: unitOf(
      SKINKS,
      stands.map(({ id }) => id),
      SKIRMISH,
    ),
    stands,
  });
}

describe("unit.reform into close order", () => {
  it("[state.reform#files] lays the regiment out in 4 files about (25, -25)", () => {
    const s1 = reformRegiment(closeOrder(4), "front");

    expect(s1.stands.map(({ id }) => id)).toEqual(REGIMENT_STAND_IDS);
    expect(positions(s1)).toEqual([
      [-12.5, -12.5],
      [12.5, -12.5],
      [37.5, -12.5],
      [62.5, -12.5],
      [-12.5, -37.5],
      [12.5, -37.5],
      [37.5, -37.5],
    ]);
    expect(facings(s1).every((facing) => facing === 0)).toBe(true);
    expect(unitCentre(s1.units[0] as Unit, s1.stands)).toEqual({ x: 25, y: -25 });
  });

  it("[state.reform#line] lays the regiment out in one rank of 7", () => {
    const s1 = reformRegiment(closeOrder(7), "front");

    expect(positions(s1)).toEqual([
      [-50, -25],
      [-25, -25],
      [0, -25],
      [25, -25],
      [50, -25],
      [75, -25],
      [100, -25],
    ]);
    expect(facings(s1).every((facing) => facing === 0)).toBe(true);
  });

  it("[state.reform#right] faces the regiment east along x = 50", () => {
    const s1 = reformRegiment(closeOrder(3), "right");

    expect(positions(s1)).toEqual([
      [50, 0],
      [50, -25],
      [50, -50],
      [25, 0],
      [25, -25],
      [25, -50],
      [0, 0],
    ]);
    expect(facings(s1).every((facing) => facing === 900)).toBe(true);
  });

  it("[state.reform#back] faces the regiment about", () => {
    const s1 = reformRegiment(closeOrder(3), "back");

    expect(positions(s1)).toEqual([
      [50, -50],
      [25, -50],
      [0, -50],
      [50, -25],
      [25, -25],
      [0, -25],
      [50, 0],
    ]);
    expect(facings(s1).every((facing) => facing === 1800)).toBe(true);
  });

  it("[state.reform#left] faces the regiment west", () => {
    const s1 = reformRegiment(closeOrder(3), "left");

    expect(positions(s1)).toEqual([
      [0, -50],
      [0, -25],
      [0, 0],
      [25, -50],
      [25, -25],
      [25, 0],
      [50, -50],
    ]);
    expect(facings(s1).every((facing) => facing === 2700)).toBe(true);
  });

  it("[state.reform#from-skirmish] forms a skirmish unit up about its centre", () => {
    const s0 = tableWithUnits({
      unit: unitOf(SKINKS, [A, B], SKIRMISH),
      stands: [stand(A, SQUARE, 0), stand(B, SQUARE, 60, 40, 900)],
    });

    const s1 = okState(applyCommand(s0, reform(SKINKS, closeOrder(2), "front")));

    expect(s1.stands.map(({ position, facing }) => [position.x, position.y, facing])).toEqual([
      [17.5, 20, 0],
      [42.5, 20, 0],
    ]);
  });

  it("[state.reform#mixed] keeps the monster's block", () => {
    const s1 = okState(applyCommand(monsterUnit(), reform(MIXED_UNIT_ID, closeOrder(4), "front")));
    const { a, m, b, c, d } = MIXED_IDS;
    const at = (id: string) => {
      const found = s1.stands.find((candidate) => candidate.id === id) as Stand;
      return [found.position.x, found.position.y];
    };

    expect([a, m, b, c, d].map(at)).toEqual([
      [-10, -10],
      [20, -20],
      [50, -10],
      [-10, -30],
      [50, -30],
    ]);
  });

  it("[state.reform#nudged] moves a reform that lands on another unit aside", () => {
    const s0: GameState = {
      ...regimentOfSeven(),
      stands: [...regimentOfSeven().stands, stand(X, SQUARE, -70, -25)],
      units: [...regimentOfSeven().units, unitOf(BLOCKER, [X])],
    };

    const s1 = okState(applyCommand(s0, reform(REGIMENT_UNIT_ID, closeOrder(7), "front")));

    expect(positions(s1)).toEqual([
      [-45, -25],
      [-20, -25],
      [5, -25],
      [30, -25],
      [55, -25],
      [80, -25],
      [105, -25],
      [-70, -25],
    ]);
  });

  it("[state.reform#history] is one step of history", () => {
    const store = createGameStore(regimentOfSeven());
    const reformed = reformRegiment(closeOrder(3), "right");

    okState(store.dispatch(reform(REGIMENT_UNIT_ID, closeOrder(3), "right")));
    store.undo();
    const undone = store.getState();
    store.redo();

    expect(undone).toEqual(regimentOfSeven());
    expect(store.getState()).toEqual(reformed);
  });
});

describe("unit.reform into skirmish", () => {
  it("[state.reform-skirmish#to-skirmish] spreads the regiment out as unit.formation's stagger does", () => {
    const s1 = reformRegiment(SKIRMISH, "front", 3);

    expect(positions(s1)).toEqual([
      [-12, -6.7],
      [25, -6.7],
      [62, -6.7],
      [-30.5, -38.7],
      [6.5, -38.7],
      [43.5, -38.7],
      [80.5, -38.7],
    ]);
    expect(s1.units[0]?.formation).toEqual(SKIRMISH);
  });

  it("[state.reform-skirmish#redress] redresses a skirmish unit facing right", () => {
    const s1 = okState(applyCommand(chainOfThree(), reform(SKINKS, SKIRMISH, "right", 1)));

    expect(s1.stands.map(({ position, facing }) => [position.x, position.y, facing])).toEqual([
      [61.3, 0, 900],
      [29.3, 18.5, 900],
      [29.3, -18.5, 900],
    ]);
  });

  it("[state.reform-skirmish#stay] changes coherency and moves nothing", () => {
    const s0 = chainOfThree();
    const spread: Formation = { type: "skirmish", chain: 25, spread: 254 };

    const s1 = okState(applyCommand(s0, reform(SKINKS, spread, "front")));

    expect(s1.stands).toBe(s0.stands);
    expect(s1.units[0]?.formation).toEqual(spread);
  });
});

describe("unit.reform errors", () => {
  it.each([
    ["an unknown unit", reform(UNKNOWN, closeOrder(3), "front"), "unit-not-found"],
    [
      "stagger with close order",
      reform(REGIMENT_UNIT_ID, closeOrder(3), "front", 3),
      "invalid-formation",
    ],
    [
      "a face into skirmish without stagger",
      reform(REGIMENT_UNIT_ID, SKIRMISH, "left"),
      "invalid-formation",
    ],
  ])("[state.reform-errors#codes] fails, changing nothing, on %s", (_label, command, code) => {
    expect(rejectedCode(regimentOfSeven(), command)).toBe(code);
  });

  it("[state.reform-errors#misfit] refuses a monster wider than the files", () => {
    expect(rejectedCode(monsterUnit(), reform(MIXED_UNIT_ID, closeOrder(1), "front"))).toBe(
      "base-misfit",
    );
  });

  it("[state.reform-errors#no-room] finds no room to face left", () => {
    const s0 = tableWithUnits(
      {
        unit: unitOf(BLOCKER, [X]),
        stands: [stand(X, { shape: "rect", width: 1829, depth: 1171 }, 0, -24)],
      },
      {
        unit: unitOf(SKINKS, [A, B], closeOrder(2)),
        stands: [stand(A, SQUARE, 0, 585), stand(B, SQUARE, 25, 585)],
      },
    );

    expect(rejectedCode(s0, reform(SKINKS, closeOrder(2), "left"))).toBe("no-room");
  });

  it("[state.reform-errors#face] fails to decode the face up at args.face", () => {
    const text =
      '{"type":"unit.reform","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"close-order","files":4},"face":"up"}}';

    expect(decodeJson(CommandSchema, text)).toEqual({
      ok: false,
      error: { code: "invalid-shape", path: "args.face", message: expect.stringMatching(/./) },
    });
  });
});
