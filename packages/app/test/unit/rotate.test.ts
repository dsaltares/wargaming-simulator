import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import {
  NEW_GAME_STAND_ID,
  NEW_GAME_UNIT_ID,
  newGame,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitId,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  handlePose,
  IDLE_ROTATE,
  type RotateEvent,
  type RotateState,
  reduceRotate,
  showsHandle,
  type Turnable,
} from "#/logic/rotate.ts";
import { NO_TURN, type Selection, turnTarget } from "#/logic/selection.ts";

const ROUND_25: Base = { shape: "round", diameter: 25 };
const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const A = "A";
const B = "B";
const C = "C";
const SKIRMISH_ID = "skirmish";
const RANK_ID = "rank";

const NEW_UNIT: Turnable = { kind: "unit", unitId: NEW_GAME_UNIT_ID };
const U1 = "U1";
const U2 = "U2";
const U3 = "U3";
const BLOCK: Turnable = { kind: "units", unitIds: [U1, U2] };

function units(...ids: string[]): Selection {
  return { kind: "units", ids };
}

function stands(...ids: string[]): Selection {
  return { kind: "stands", ids };
}

/** A skirmish unit of round 25 mm stands `A` and `B`, both facing 0. */
function skirmishPair(bx: number): GameState {
  const unit = unitOf(SKIRMISH_ID, [A, B]);
  return tableWithUnits({ unit, stands: [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, bx)] });
}

/** The rank of `state.rotate-unit#regiment`: 3 files of 25 × 25 mm stands, `A` at (0, 0). */
function rank(): GameState {
  const unit = unitOf(RANK_ID, [A, B, C], { type: "close-order", files: 3 });
  const members = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 25), standAt(C, SQUARE_25, 50)];
  return tableWithUnits({ unit, stands: members });
}

/** A close-order unit of 3 files of 25 × 25 mm stands `<id>-0` to `<id>-2`, the first at (x, y). */
function rankOf(id: string, x: number, y: number) {
  const ids = [0, 1, 2].map((index) => `${id}-${index}`);
  return {
    unit: unitOf(id, ids, { type: "close-order", files: 3 }),
    stands: ids.map((standId, index) => standAt(standId, SQUARE_25, x + index * 25, y)),
  };
}

/** The units `U1` and `U2` of `state.wheel-frame#group`. */
function line(): GameState {
  return tableWithUnits(rankOf(U1, 0, 0), rankOf(U2, 100, 0));
}

/** The units `U1` and `U3` of `state.turn-units#column`. */
function column(): GameState {
  return tableWithUnits(rankOf(U1, 0, 0), rankOf(U3, 0, -25));
}

function positions(game: GameState, ...unitIds: string[]): PlanePoint[] {
  return unitIds.flatMap((id) =>
    [0, 1, 2].map((index) => standOf(game, `${id}-${index}`).position),
  );
}

function target(selection: Selection, game: GameState): Turnable {
  const found = turnTarget(selection, game);
  if (found.kind === "none") {
    throw new Error("The selection has nothing to turn");
  }
  return found;
}

function handleAt(game: GameState, selection: Selection): PlanePoint {
  const pose = handlePose(IDLE_ROTATE, target(selection, game), game);
  if (pose === null) {
    throw new Error("The target has no stands");
  }
  return pose.centre;
}

function offFrom(point: PlanePoint, x: number, y: number): number {
  return Math.hypot(point.x - x, point.y - y);
}

/** Feeds the events through reduceRotate for `turned`, collecting every command it emits. */
function run(game: GameState, turned: Turnable, ...events: RotateEvent[]) {
  let state: RotateState = { kind: "idle" };
  const commands: Command[] = [];
  for (const event of [{ type: "press", target: turned } as const, ...events]) {
    const result = reduceRotate(state, event, game);
    state = result.state;
    if (result.command !== undefined) {
      commands.push(result.command);
    }
  }
  const drawn = state.kind === "turning" ? state.stands[0].facing : undefined;
  return { state, commands, drawn };
}

const RELEASE: RotateEvent = { type: "release" };

function move(x: number, y: number, shift = false): RotateEvent {
  return { type: "move", point: { x, y }, shift };
}

function applied(game: GameState, commands: Command[]): GameState {
  return commands.reduce((current, command) => {
    const result = applyCommand(current, command);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    return result.state;
  }, game);
}

function standOf(game: GameState, id: string): Stand {
  const stand = game.stands.find((candidate) => candidate.id === id);
  if (stand === undefined) {
    throw new Error(`No stand ${id}`);
  }
  return stand;
}

describe("turn target", () => {
  it("[rotate.handle#hidden] none for no selection, units facing different ways, or several stands", () => {
    const game = tableWith(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200, 0, 900));

    expect(turnTarget(units(), game)).toEqual(NO_TURN);
    expect(turnTarget(units(unitId(0), unitId(1)), game)).toEqual(NO_TURN);
    expect(turnTarget(stands(A, B), game)).toEqual(NO_TURN);
    expect(turnTarget(units(unitId(0)), game)).toEqual({ kind: "unit", unitId: unitId(0) });
  });

  it("[rotate.handle#regiment-stand] none for one stand of a regiment", () => {
    const S5 = REGIMENT_STAND_IDS[4] ?? "";

    expect(turnTarget(stands(S5), regimentOfSeven())).toEqual(NO_TURN);
  });

  it("[rotate.handle#skirmish] a skirmish stand, or a stand alone in its unit, turns alone", () => {
    expect(turnTarget(stands(A), skirmishPair(100))).toEqual({ kind: "stand", standId: A });
    expect(turnTarget(stands(NEW_GAME_STAND_ID), newGame())).toEqual({
      kind: "stand",
      standId: NEW_GAME_STAND_ID,
    });
  });
});

describe("rotate handle", () => {
  it("[rotate.handle#north] sits at (0, -27.5) for the new game's unit", () => {
    expect(offFrom(handleAt(newGame(), units(NEW_GAME_UNIT_ID)), 0, -27.5)).toBeLessThanOrEqual(
      0.5,
    );
  });

  it("[rotate.handle#turned] sits at (55, 0) for a turned oval, as a unit or a stand", () => {
    const game = tableWith(standAt(A, { shape: "oval", width: 35, depth: 60 }, 100, 0, 900));

    expect(offFrom(handleAt(game, units(unitId(0))), 55, 0)).toBeLessThanOrEqual(0.5);
    expect(offFrom(handleAt(game, stands(A)), 55, 0)).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#hidden] shows only for a target and no drag", () => {
    expect(showsHandle(NO_TURN, { dragging: false })).toBe(false);
    expect(showsHandle(NEW_UNIT, { dragging: true })).toBe(false);
    expect(showsHandle(NEW_UNIT, { dragging: false })).toBe(true);
  });

  it("[rotate.handle#regiment] sits at (25, -77.5) for the 7-stand regiment", () => {
    expect(
      offFrom(handleAt(regimentOfSeven(), units(REGIMENT_UNIT_ID)), 25, -77.5),
    ).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#skirmish] sits at (50, -27.5) for a skirmish pair", () => {
    expect(offFrom(handleAt(skirmishPair(100), units(SKIRMISH_ID)), 50, -27.5)).toBeLessThanOrEqual(
      0.5,
    );
  });

  it("[rotate.handle#regiment] follows the drawn facing of a turn", () => {
    const game = rank();
    const { state } = run(game, target(units(RANK_ID), game), move(-75, 0));

    const pose = handlePose(state, target(units(RANK_ID), game), game);

    expect(pose?.facing).toBe(2700);
    expect(offFrom(pose?.centre ?? { x: Number.NaN, y: 0 }, 25 - 12.5 - 15, 0)).toBeLessThanOrEqual(
      0.5,
    );
  });
});

describe("rotate drag", () => {
  it("[rotate.drag#east] turning from (-100, 0) to face east applies one unit.rotate to 900, no change none", () => {
    const game = newGame();
    const { state, commands } = run(game, NEW_UNIT, move(-100, 0), RELEASE);

    expect(state).toEqual(IDLE_ROTATE);
    expect(commands).toEqual([
      { type: "unit.rotate", args: { unitId: NEW_GAME_UNIT_ID, facing: 900 } },
    ]);
    expect(standOf(applied(game, commands), NEW_GAME_STAND_ID).facing).toBe(900);
    expect(run(game, NEW_UNIT, move(0, -100), RELEASE).commands).toEqual([]);
  });

  it("[rotate.drag#east] faces west and south-west across the 0/3600 wrap", () => {
    const game = newGame();

    expect(run(game, NEW_UNIT, move(100, 0)).drawn).toBe(2700);
    expect(run(game, NEW_UNIT, move(100, 100)).drawn).toBe(2250);
    expect(run(game, NEW_UNIT, move(0.01, -100)).drawn).toBe(0);
  });

  it("[rotate.drag#precision] tenths without Shift, 15° with Shift, and no command", () => {
    const game = newGame();
    const plain = run(game, NEW_UNIT, move(-100, -30));
    const shifted = run(game, NEW_UNIT, move(-100, -30), move(-100, -30, true));

    expect(plain.drawn).toBe(733);
    expect(shifted.drawn).toBe(750);
    expect(standOf(game, NEW_GAME_STAND_ID).facing).toBe(0);
    expect([...plain.commands, ...shifted.commands]).toEqual([]);
  });

  it("[rotate.drag#escape] a cancel ends the turn and applies no command", () => {
    const game = newGame();
    const turned = run(game, NEW_UNIT, move(-100, 0));
    const cancelled = run(game, NEW_UNIT, move(-100, 0), { type: "cancel" }, RELEASE);

    expect(turned.drawn).toBe(900);
    expect(cancelled.state).toEqual(IDLE_ROTATE);
    expect(cancelled.commands).toEqual([]);
  });

  it("[rotate.drag#edge] a turn stops at the table edge, as the command does", () => {
    const game = tableWith(standAt(A, SQUARE_25, 902));
    const turned = target(units(unitId(0)), game);
    const { drawn } = run(game, turned, move(892, -10));
    const { commands } = run(game, turned, move(892, -10), RELEASE);

    expect(drawn).toBe(23);
    expect(commands).toHaveLength(1);
    expect(standOf(applied(game, commands), A).facing).toBe(23);
  });

  it("[rotate.drag#regiment] the rank turns about its centre, drawn as the command leaves it", () => {
    const game = rank();
    const turned = target(units(RANK_ID), game);
    const { state } = run(game, turned, move(-75, 0));
    const { commands } = run(game, turned, move(-75, 0), RELEASE);
    const after = applied(game, commands);

    expect(commands).toEqual([{ type: "unit.rotate", args: { unitId: RANK_ID, facing: 900 } }]);
    expect([A, B, C].map((id) => standOf(after, id))).toEqual([
      standAt(A, SQUARE_25, 25, 25, 900),
      standAt(B, SQUARE_25, 25, 0, 900),
      standAt(C, SQUARE_25, 25, -25, 900),
    ]);
    expect(state.kind === "turning" ? state.stands : []).toEqual(
      [A, B, C].map((id) => standOf(after, id)),
    );
  });

  it("[rotate.drag#stand] one skirmish stand turns alone with stand.rotate", () => {
    const game = skirmishPair(50);
    const { commands } = run(game, target(stands(A), game), move(0, 100), RELEASE);
    const after = applied(game, commands);

    expect(commands).toEqual([{ type: "stand.rotate", args: { standId: A, facing: 1800 } }]);
    expect(standOf(after, A).facing).toBe(1800);
    expect(standOf(after, B).facing).toBe(0);
  });
});

describe("block turn", () => {
  it("[rotate.block-handle#line] several units facing the same way turn as one block", () => {
    const game = line();

    expect(turnTarget(units(U1, U2), game)).toEqual(BLOCK);
    expect(offFrom(handleAt(game, units(U1, U2)), 75, -27.5)).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.block-handle#column] sits at (25, -52.5) behind a column of two ranks", () => {
    expect(offFrom(handleAt(column(), units(U1, U3)), 25, -52.5)).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.block-drag#quarter] turning to face east applies one units.turn of 900", () => {
    const game = line();
    const { state, commands } = run(game, BLOCK, move(-25, 0), RELEASE);
    const after = applied(game, commands);

    expect(state).toEqual(IDLE_ROTATE);
    expect(commands).toEqual([{ type: "units.turn", args: { unitIds: [U1, U2], turn: 900 } }]);
    expect(positions(after, U1, U2)).toEqual([
      { x: 75, y: 75 },
      { x: 75, y: 50 },
      { x: 75, y: 25 },
      { x: 75, y: -25 },
      { x: 75, y: -50 },
      { x: 75, y: -75 },
    ]);
    expect(after.stands.map(({ facing }) => facing)).toEqual([900, 900, 900, 900, 900, 900]);
  });

  it("[rotate.block-drag#quarter] the drawn stands are what the command leaves", () => {
    const game = line();
    const { state } = run(game, BLOCK, move(-25, 0));
    const after = applied(game, run(game, BLOCK, move(-25, 0), RELEASE).commands);

    expect(state.kind === "turning" ? state.stands : []).toEqual(after.stands);
  });

  it("[rotate.block-drag#quarter] a half turn is clockwise, and no turn applies nothing", () => {
    const game = line();

    expect(run(game, BLOCK, move(75, 100), RELEASE).commands).toEqual([
      { type: "units.turn", args: { unitIds: [U1, U2], turn: 1800 } },
    ]);
    expect(run(game, BLOCK, move(75, -100), RELEASE).commands).toEqual([]);
  });

  it("[rotate.block-drag#precision] tenths without Shift, 15° with Shift, and no command", () => {
    const game = line();
    const plain = run(game, BLOCK, move(-25, -30));
    const shifted = run(game, BLOCK, move(-25, -30), move(-25, -30, true));

    expect(
      plain.state.kind === "turning" && plain.state.stands.map(({ facing }) => facing),
    ).toEqual([733, 733, 733, 733, 733, 733]);
    expect(
      shifted.state.kind === "turning" && shifted.state.stands.map(({ facing }) => facing),
    ).toEqual([750, 750, 750, 750, 750, 750]);
    expect(game.stands.every(({ facing }) => facing === 0)).toBe(true);
    expect([...plain.commands, ...shifted.commands]).toEqual([]);
  });

  it("[rotate.block-drag#escape] a cancel ends the turn and applies no command", () => {
    const cancelled = run(line(), BLOCK, move(-25, 0), { type: "cancel" }, RELEASE);

    expect(cancelled.state).toEqual(IDLE_ROTATE);
    expect(cancelled.commands).toEqual([]);
  });
});
