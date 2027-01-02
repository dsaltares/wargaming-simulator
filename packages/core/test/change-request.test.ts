import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Die, Roll } from "#/model/dice.ts";
import type { GameState } from "#/model/game-state.ts";
import { type ChangeRequest, ChangeRequestSchema, changeOf } from "#/shared/change-request.ts";
import { hashRolls } from "#/shared/state-hash.ts";
import { newGame } from "./fixtures.ts";
import { queuedRandom } from "./queued-random.ts";
import {
  changeId,
  moveChange,
  playersChange,
  redoChange,
  STAND_A,
  threeStands,
  undoChange,
} from "./shared-fixtures.ts";

const ID = changeId("a", 1);
const PLAYERS = [
  { seat: 1, name: "Ann", colour: "red" },
  { seat: 2, name: "Bo", colour: "blue" },
] as const;

function d6Roll(target: number | null, ...faces: number[]): Roll {
  const dice: Die[] = faces.map((face) => ({ kind: "d6", face }));
  return { dice, target, reroll: null };
}

function gameWith(...rolls: Roll[]): GameState {
  return { ...newGame(), rolls };
}

function decodes(value: unknown): boolean {
  return ChangeRequestSchema.safeParse(value).success;
}

function rerollOf(state: GameState): ChangeRequest {
  return { id: ID, type: "reroll", which: "failed", replaces: hashRolls(state.rolls) };
}

function neverCalled(): number {
  throw new Error("Nothing should be drawn");
}

describe("what a browser may ask for", () => {
  it.each<[string, ChangeRequest]>([
    ["a command", moveChange(ID, STAND_A, 100)],
    ["a players.set", playersChange(ID, threeStands(), [...PLAYERS])],
    ["an undo", undoChange(ID, changeId("b", 1))],
    ["a redo", redoChange(ID, changeId("b", 1))],
    ["a roll", { id: ID, type: "roll", dice: ["d6", "scatter"], target: 4 }],
    ["a roll without a target", { id: ID, type: "roll", dice: ["d3"], target: null }],
    ["a reroll", rerollOf(newGame())],
  ])("encodes and decodes %s", (_, request) => {
    expect(decodeJson(ChangeRequestSchema, encodeJson(ChangeRequestSchema, request))).toEqual({
      ok: true,
      value: request,
    });
  });

  it.each([
    [
      "a dice.roll command",
      {
        id: ID,
        type: "command",
        command: {
          type: "dice.roll",
          args: { dice: [{ kind: "d6", face: 6 }], target: 4, seed: 1 },
        },
      },
    ],
    [
      "a dice.reroll command",
      {
        id: ID,
        type: "command",
        command: { type: "dice.reroll", args: { which: "failed", faces: [6], seed: 1 } },
      },
    ],
    ["a roll of no dice", { id: ID, type: "roll", dice: [], target: null }],
    ["a roll of 51 dice", { id: ID, type: "roll", dice: Array(51).fill("d6"), target: null }],
    ["a target of 7", { id: ID, type: "roll", dice: ["d6"], target: 7 }],
    ["a roll with faces", { id: ID, type: "roll", dice: ["d6"], target: null, faces: [6] }],
    ["a reroll without replaces", { id: ID, type: "reroll", which: "failed" }],
    [
      "a players.set without replaces",
      { ...playersChange(ID, threeStands(), [...PLAYERS]), replaces: undefined },
    ],
  ])("refuses %s", (_, request) => {
    expect(decodes(request)).toBe(false);
  });

  it("accepts a roll of 50 dice", () => {
    expect(decodes({ id: ID, type: "roll", dice: Array(50).fill("d6"), target: 6 })).toBe(true);
  });
});

describe("changeOf", () => {
  it("turns a roll into a dice.roll command with the request's id", () => {
    const request: ChangeRequest = { id: ID, type: "roll", dice: ["d6", "scatter"], target: 5 };

    expect(changeOf(newGame(), request, queuedRandom(2, 2, 2, 2))).toEqual({
      ok: true,
      change: {
        id: ID,
        type: "command",
        command: {
          type: "dice.roll",
          args: {
            dice: [
              { kind: "d6", face: 3 },
              { kind: "scatter", face: 3, heading: 2 },
            ],
            target: 5,
            seed: 2,
          },
        },
      },
    });
  });

  it("turns a reroll of the rolls shown into a dice.reroll command with the request's id", () => {
    const state = gameWith(d6Roll(4, 1, 4, 2, 6));

    expect(changeOf(state, rerollOf(state), queuedRandom(0, 11, 5))).toEqual({
      ok: true,
      change: {
        id: ID,
        type: "command",
        command: { type: "dice.reroll", args: { which: "failed", faces: [1, 6], seed: 5 } },
      },
    });
  });

  it("refuses a reroll of other rolls with rolls-changed, drawing nothing", () => {
    const shown = gameWith(d6Roll(4, 1, 1, 6));
    const state = gameWith(d6Roll(4, 1, 1, 6), d6Roll(4, 1, 6));

    expect(changeOf(state, rerollOf(shown), neverCalled)).toEqual({
      ok: false,
      refusal: "rolls-changed",
    });
  });

  it.each([
    ["no roll", gameWith(), "no-roll"],
    ["a latest roll without a target", gameWith(d6Roll(null, 1, 2)), "no-target"],
    ["no failed dice", gameWith(d6Roll(4, 5, 6)), "nothing-to-reroll"],
  ])(
    "refuses a reroll of the rolls shown when there is %s, drawing nothing",
    (_, state, refusal) => {
      expect(changeOf(state, rerollOf(state), neverCalled)).toEqual({ ok: false, refusal });
    },
  );

  it.each<[string, ChangeRequest]>([
    ["a command", moveChange(ID, STAND_A, 100)],
    ["an undo", undoChange(ID, changeId("b", 1))],
    ["a redo", redoChange(ID, changeId("b", 1))],
  ])("returns %s as it is, drawing nothing", (_, request) => {
    expect(changeOf(threeStands(), request, neverCalled)).toEqual({ ok: true, change: request });
  });
});
