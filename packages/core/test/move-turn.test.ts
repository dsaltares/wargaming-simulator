import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import type { Base } from "#/model/base.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import type { Point } from "#/model/geometry.ts";
import { turnedAndMoved } from "#/model/placement.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  rejectedCode,
  standAt,
  tableWith,
  tableWithUnits,
  unitId,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const RANK = "RankXXXXXXXXXXXXXXXXX";
const SKIRMISH = "SkirmishXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };

function turningMove(unitIds: string[], by: Point, about: Point, turn: number): Command {
  return { type: "units.move", args: { unitIds, by, turn: { about, by: turn } } };
}

function placed(state: GameState, ids: readonly string[]) {
  return ids.map((id) => {
    const stand = state.stands.find((candidate) => candidate.id === id);
    if (stand === undefined) {
      throw new Error(`missing stand ${id}`);
    }
    return { position: stand.position, facing: stand.facing };
  });
}

function at(facing: number, ...points: [number, number][]) {
  return points.map(([x, y]) => ({ position: { x, y }, facing }));
}

const rank = () =>
  tableWithUnits({
    unit: unitOf(RANK, [A, B, C], { type: "close-order", files: 3 }),
    stands: [standAt(A, SQUARE, 0), standAt(B, SQUARE, 25), standAt(C, SQUARE, 50)],
  });

const RANK_TURN = turningMove([RANK], { x: 0, y: 100 }, { x: 25, y: 0 }, 900);

/** `A`'s one-stand unit (the first) and a round stand `B` 25 mm across at (100, 0). */
const squareBeforeRound = (x: number) => tableWith(standAt(A, SQUARE, x), standAt(B, ROUND, 100));

describe("state.move-turn", () => {
  it("[state.move-turn#rank] turns a rank a quarter about (25, 0), then moves it by (0, 100)", () => {
    const s1 = okState(applyCommand(rank(), RANK_TURN));

    expect(placed(s1, [A, B, C])).toEqual(at(900, [25, 125], [25, 100], [25, 75]));
  });

  it("[state.move-turn#skirmish] turns a skirmish unit half round about (50, 0) as one", () => {
    const s0 = tableWithUnits({
      unit: unitOf(SKIRMISH, [A, B]),
      stands: [standAt(A, ROUND, 0), standAt(B, ROUND, 100)],
    });

    const s1 = okState(
      applyCommand(s0, turningMove([SKIRMISH], { x: 0, y: 0 }, { x: 50, y: 0 }, 1800)),
    );

    expect(placed(s1, [A, B])).toEqual(at(1800, [100, 0], [0, 0]));
  });

  it("[state.move-turn#contact] stops the turned stand at (75, 0), touching B", () => {
    const s1 = okState(
      applyCommand(
        squareBeforeRound(0),
        turningMove([unitId(0)], { x: 100, y: 0 }, { x: 0, y: 0 }, 900),
      ),
    );

    expect(placed(s1, [A, B])).toEqual([...at(900, [75, 0]), ...at(0, [100, 0])]);
  });

  it("[state.move-turn#no-room] succeeds leaving A unturned at (75, 0) when no step is free", () => {
    const result = applyCommand(
      squareBeforeRound(75),
      turningMove([unitId(0)], { x: 35, y: 0 }, { x: 75, y: 0 }, 450),
    );

    expect(placed(okState(result), [A])).toEqual(at(0, [75, 0]));
  });

  it("[state.move-turn#json] decodes and encodes a turning move back to the same text", () => {
    const text =
      '{"type":"units.move","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"by":{"x":0,"y":30},"turn":{"about":{"x":0,"y":37},"by":30}}}';

    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it("[state.move-turn#history] undoes and redoes a turning move as one step", () => {
    const store = createGameStore(rank());
    store.dispatch(RANK_TURN);

    store.undo();
    expect(placed(store.getState(), [A, B, C])).toEqual(at(0, [0, 0], [25, 0], [50, 0]));

    store.redo();
    expect(placed(store.getState(), [A, B, C])).toEqual(at(900, [25, 125], [25, 100], [25, 75]));
  });

  it("stops a turned stand that would leave the table at its edge", () => {
    const s0 = tableWith(standAt(A, SQUARE, 800));

    const s1 = okState(
      applyCommand(s0, turningMove([unitId(0)], { x: 200, y: 0 }, { x: 800, y: 0 }, 900)),
    );

    expect(placed(s1, [A])).toEqual(at(900, [902, 0]));
  });

  it("a zero turn moves exactly as a plain move", () => {
    const s0 = squareBeforeRound(0);
    const plain: Command = {
      type: "units.move",
      args: { unitIds: [unitId(0)], by: { x: 100, y: 0 } },
    };

    const turning = okState(
      applyCommand(s0, turningMove([unitId(0)], { x: 100, y: 0 }, { x: 0, y: 0 }, 0)),
    );

    expect(turning).toEqual(okState(applyCommand(s0, plain)));
  });
});

describe("state.move-turn-errors", () => {
  it("[state.move-turn-errors#codes] rejects invalid turns, changing nothing", () => {
    const codes = [
      turningMove([NEW_GAME_UNIT_ID], { x: 10, y: 0 }, { x: 0, y: 0 }, 1801),
      turningMove([NEW_GAME_UNIT_ID], { x: 10, y: 0 }, { x: 0, y: 0 }, 12.5),
      turningMove([NEW_GAME_UNIT_ID], { x: 10, y: 0 }, { x: 0.05, y: 0 }, 100),
    ].map((command) => rejectedCode(newGame(), command));

    expect(codes).toEqual(["invalid-turn", "invalid-turn", "invalid-position"]);
  });
});

describe("turnedAndMoved", () => {
  it("gives the stands where a free turning move puts them", () => {
    const s0 = rank();
    const s1 = okState(applyCommand(s0, RANK_TURN));

    const drawn = turnedAndMoved(s0, [RANK], { about: { x: 25, y: 0 }, by: 900 }, { x: 0, y: 100 });

    expect(drawn).toEqual(s1.stands.filter((stand: Stand) => [A, B, C].includes(stand.id)));
  });
});
