import { expect } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { CommandResult } from "#/commands/command-result.ts";
import type { Base } from "#/model/base.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import type { Formation, Unit } from "#/model/unit.ts";
import { createNewGame } from "#/new-game.ts";

/** The IDs `state.model#example` gives a new game's stand and unit. */
export const NEW_GAME_STAND_ID = "V1StGXR8_Z5jdHi6B-myT";
export const NEW_GAME_UNIT_ID = "U1nitXq8_Pw3rTz-k7Ld5";

/** A new game with the IDs of `state.model#example`. */
export function newGame(): GameState {
  return createNewGame({ newId: idsFrom(NEW_GAME_STAND_ID, NEW_GAME_UNIT_ID) });
}

/** An ID generator handing out the given IDs in turn. */
export function idsFrom(...ids: EntityId[]): () => EntityId {
  let next = 0;
  return () => {
    const id = ids[next++];
    if (id === undefined) {
      throw new Error("ran out of IDs");
    }
    return id;
  };
}

export function standAt(id: string, base: Base, x: number, y = 0, facing = 0): Stand {
  return { id, base, position: { x, y }, facing };
}

// req: state.membership
/** The skirmish formation a stand gets when a scenario names no unit. */
export const LONE_SKIRMISH: Formation = { type: "skirmish", chain: 25, spread: 229 };

/** A unit ID for test states: "U" and the index, padded to 21 characters. */
export function unitId(index: number): EntityId {
  return `U${String(index).padStart(20, "0")}`;
}

export function unitOf(
  id: EntityId,
  standIds: EntityId[],
  formation: Formation = LONE_SKIRMISH,
  name = "Unit",
): Unit {
  return { id, name, formation, standIds };
}

// req: state.membership
/** A 6 × 4 ft table holding only the given stands, each alone in its own skirmish unit. */
export function tableWith(...stands: Stand[]): GameState {
  return {
    table: { width: 1829, depth: 1219, mat: "grass" },
    terrain: [],
    stands,
    units: stands.map((stand, index) => unitOf(unitId(index), [stand.id])),
    rolls: [],
  };
}

/** A 6 × 4 ft table holding only the given units and their stands, in that order. */
export function tableWithUnits(...units: { unit: Unit; stands: Stand[] }[]): GameState {
  return {
    table: { width: 1829, depth: 1219, mat: "grass" },
    terrain: [],
    stands: units.flatMap(({ stands }) => stands),
    units: units.map(({ unit }) => unit),
    rolls: [],
  };
}

/** The state a successful command produced; fails the test on an error. */
export function okState(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.error.code}`);
  }
  return result.state;
}

/** Applies the command, expecting an error and the state left exactly as it was; its code. */
export function rejectedCode(s0: GameState, command: Command) {
  const copy = structuredClone(s0);
  const result = applyCommand(s0, command);
  expect(result).not.toHaveProperty("state");
  expect(s0).toEqual(copy);
  return result.ok ? undefined : result.error.code;
}

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };

/** `S1` to `S7` of the regiment of `state.close-order#layout`. */
export const REGIMENT_STAND_IDS = [1, 2, 3, 4, 5, 6, 7].map((n) => `S${n}`.padEnd(21, "X"));
export const REGIMENT_UNIT_ID = "RegimentXXXXXXXXXXXXX";

// req: state.close-order
/**
 * The 7-stand regiment of `state.close-order#layout`: 3 files of 25 × 25 mm stands facing 0,
 * `S1` at (0, 0), alone on a 6 × 4 ft table.
 */
export function regimentOfSeven(): GameState {
  const slots: [number, number][] = [
    [0, 0],
    [25, 0],
    [50, 0],
    [0, -25],
    [25, -25],
    [50, -25],
    [0, -50],
  ];
  const stands = REGIMENT_STAND_IDS.map((id, i) => {
    const [x, y] = slots[i] ?? [0, 0];
    return standAt(id, SQUARE_25, x, y);
  });
  const unit = unitOf(
    REGIMENT_UNIT_ID,
    [...REGIMENT_STAND_IDS],
    { type: "close-order", files: 3 },
    "Regiment",
  );
  return tableWithUnits({ unit, stands });
}

const SQUARE_20: Base = { shape: "rect", width: 20, depth: 20 };
const SQUARE_40: Base = { shape: "rect", width: 40, depth: 40 };

/** The stands `A`, `M`, `B`, `C` and `D` of the mixed units of `state.packing`. */
export const MIXED_IDS = {
  a: "MixedAXXXXXXXXXXXXXXX",
  m: "MixedMXXXXXXXXXXXXXXX",
  b: "MixedBXXXXXXXXXXXXXXX",
  c: "MixedCXXXXXXXXXXXXXXX",
  d: "MixedDXXXXXXXXXXXXXXX",
} as const;
export const MIXED_UNIT_ID = "MixedUnitXXXXXXXXXXXX";

// req: state.packing
/**
 * The unit of `state.packing#monster`: 3 files of `A`, `M`, `B`, `C` and `D` facing 0, `M` on a
 * 40 × 40 mm rect base and the rest on 20 × 20 mm, laid out with `A` at (0, 0).
 */
export function monsterUnit(): GameState {
  const { a: A, m: M, b: B, c: C, d: D } = MIXED_IDS;
  const stands = [
    standAt(A, SQUARE_20, 0, 0),
    standAt(M, SQUARE_40, 30, -10),
    standAt(B, SQUARE_20, 0, -20),
    standAt(C, SQUARE_20, 0, -40),
    standAt(D, SQUARE_20, 20, -40),
  ];
  const unit = unitOf(MIXED_UNIT_ID, [A, M, B, C, D], { type: "close-order", files: 3 }, "Mixed");
  return tableWithUnits({ unit, stands });
}

// req: state.packing
/**
 * The unit of `state.packing#gap`: 2 files of a 20 × 20 mm rect stand `A` at (0, 0) and a
 * 40 × 40 mm rect stand `M` at (10, -30), facing 0.
 */
export function gapUnit(): GameState {
  const { a: A, m: M } = MIXED_IDS;
  const stands = [standAt(A, SQUARE_20, 0, 0), standAt(M, SQUARE_40, 10, -30)];
  const unit = unitOf(MIXED_UNIT_ID, [A, M], { type: "close-order", files: 2 }, "Mixed");
  return tableWithUnits({ unit, stands });
}
