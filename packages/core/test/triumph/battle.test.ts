import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { createEmptyGame } from "#/new-game.ts";
import {
  type Battle,
  BattleSchema,
  type BattleStep,
  battleSteps,
  nextStep,
  type Side,
  stepSide,
  withLateCamp,
} from "#/triumph/battle.ts";
import { newGame, okState, standAt, unitOf } from "#test/fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const BATTLE_JSON = '{"advantage":"b","flankMarches":["a"],"lateCamps":[],"step":"first-camp"}';
const BATTLE_GAME_JSON = DEFAULT_GAME_JSON.replace(
  /\}$/,
  `,"battle":${BATTLE_JSON},"game":"triumph"}`,
);
const ARMIES_JSON =
  '"armies":{"a":{"invasion":3,"maneuver":1,"topographies":["steppe"]},"b":{"invasion":1,"maneuver":2,"topographies":["dry"]}},';
const BATTLE_SET_JSON =
  '{"type":"battle.set","args":{"battle":{"advantage":"a","flankMarches":[],"lateCamps":["b"],"step":"second-camp"}}}';
const TRIUMPH_TABLE = { width: 960, depth: 640, mat: "grass" } as const;
const UNIT_ID = "UnitXXXXXXXXXXXXXXXXX";
const STAND_ID = "StandXXXXXXXXXXXXXXXX";
const TOKEN_ID = "TokenXXXXXXXXXXXXXXXX";
const LATE_CAMPS: Side[][] = [[], ["a"], ["b"], ["a", "b"]];
const ADVANTAGES: Side[] = ["a", "b"];

function newTriumphGame(): GameState {
  return createEmptyGame({ game: "triumph", table: TRIUMPH_TABLE });
}

function battle(fields: Partial<Battle> = {}): Battle {
  return { advantage: "a", flankMarches: [], lateCamps: [], step: "first-camp", ...fields };
}

function setBattle(fields: Partial<Battle> = {}): Command {
  return { type: "battle.set", args: { battle: battle(fields) } };
}

function failure(text: string): { code: string; path: string } | undefined {
  const result = decodeJson(GameStateSchema, text);
  return result.ok ? undefined : { code: result.error.code, path: result.error.path };
}

function withBattleField(from: string, to: string): string {
  return BATTLE_GAME_JSON.replace(from, to);
}

describe("battle.state", () => {
  it("[battle.state#json] decodes a deployment and encodes it back to the same text", () => {
    const decoded = decodeJson(GameStateSchema, BATTLE_GAME_JSON);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(decoded.value.battle?.step).toBe("first-camp");
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(BATTLE_GAME_JSON);
    expect(Object.keys(decoded.value.battle ?? {})).not.toContain("armies");
  });

  it("[battle.state#json] decodes a deployment with its armies and encodes it back to the same text", () => {
    const text = withBattleField('"advantage":"b",', `"advantage":"b",${ARMIES_JSON}`);
    const decoded = decodeJson(GameStateSchema, text);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(decoded.value.battle?.armies?.b).toEqual({
      invasion: 1,
      maneuver: 2,
      topographies: ["dry"],
    });
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(text);
  });

  it("[battle.state#invalid] rejects armies with an unanswered field at battle.armies", () => {
    const text = withBattleField(
      '"advantage":"b",',
      `"advantage":"b",${ARMIES_JSON.replace('"maneuver":1,', "")}`,
    );
    expect(failure(text)).toEqual({ code: "invalid-shape", path: "battle.armies.a.maneuver" });
  });

  it.each([
    ['"advantage":"b"', '"advantage":1', "battle.advantage"],
    ['"flankMarches":["a"]', '"flankMarches":["b","a"]', "battle.flankMarches"],
    ['"lateCamps":[]', '"lateCamps":["a","a"]', "battle.lateCamps"],
    ['"step":"first-camp"', '"step":"lunch"', "battle.step"],
  ])("[battle.state#invalid] rejects %s replaced by %s at %s", (from, to, path) => {
    expect(failure(withBattleField(from, to))).toEqual({
      code: "invalid-shape",
      path: expect.stringMatching(new RegExp(`^${path.replace(".", "\\.")}`)),
    });
  });

  it.each([
    ['"step":"first-camp"', '"step":"late-first-camp"'],
    ['"lateCamps":[]', '"lateCamps":["a"]'],
  ])("[battle.state#step] rejects %s replaced by %s at battle.step", (from, to) => {
    expect(failure(withBattleField(from, to))).toEqual({
      code: "invalid-shape",
      path: "battle.step",
    });
  });

  it.each([
    ['"lateCamps":[]', '"lateCamps":["b","b"]', "battle.lateCamps"],
    ['"flankMarches":["a"]', '"flankMarches":["a","b","a"]', "battle.flankMarches"],
  ])("rejects %s replaced by %s at %s", (from, to, path) => {
    expect(failure(withBattleField(from, to))?.path).toMatch(new RegExp(`^${path}`));
  });

  it("encodes a state without a battle as before", () => {
    expect(encodeJson(GameStateSchema, newGame())).toBe(DEFAULT_GAME_JSON);
  });
});

describe("battle.command", () => {
  it("[battle.command#json] round-trips battle.set and rejects it without a battle", () => {
    const decoded = decodeJson(CommandSchema, BATTLE_SET_JSON);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(encodeJson(CommandSchema, decoded.value)).toBe(BATTLE_SET_JSON);

    const empty = decodeJson(CommandSchema, '{"type":"battle.set","args":{}}');
    expect(empty.ok ? undefined : empty.error).toMatchObject({
      code: "invalid-shape",
      path: "args.battle",
    });
  });

  it("[battle.command#undo] sets the step twice, and two undos remove the battle", () => {
    const store = createGameStore(newTriumphGame());
    expect(store.dispatch(setBattle({ step: "first-camp" })).ok).toBe(true);
    expect(store.dispatch(setBattle({ step: "second-camp" })).ok).toBe(true);
    expect(store.getState().battle?.step).toBe("second-camp");

    expect(store.undo()).toBe(true);
    expect(store.getState().battle?.step).toBe("first-camp");

    expect(store.undo()).toBe(true);
    expect("battle" in store.getState()).toBe(false);
  });

  it("replaces the battle and changes nothing else", () => {
    const before = okState(applyCommand(newTriumphGame(), setBattle({ step: "first-camp" })));
    const after = okState(applyCommand(before, setBattle({ advantage: "b", step: "centre" })));
    expect(after).toEqual({ ...before, battle: battle({ advantage: "b", step: "centre" }) });
  });

  const players: Command = {
    type: "players.set",
    args: {
      players: [
        { seat: 1, name: "Ann", colour: "red" },
        { seat: 2, name: "Bo", colour: "blue" },
      ],
    },
  };
  const others: Command[] = [
    {
      type: "unit.add",
      args: {
        unit: unitOf(UNIT_ID, [STAND_ID], undefined, "Blades"),
        stands: [standAt(STAND_ID, { shape: "rect", width: 40, depth: 20 }, 0, 200)],
      },
    },
    { type: "unit.rename", args: { unitId: UNIT_ID, name: "Spears" } },
    { type: "stand.rotate", args: { standId: STAND_ID, facing: 900 } },
    { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 10, y: 0 } } },
    { type: "units.set-player", args: { unitIds: [UNIT_ID], player: 2 } },
    {
      type: "loose.add",
      args: { token: { id: TOKEN_ID, kind: "objective", position: { x: 0, y: 0 } } },
    },
    { type: "loose.remove", args: { tokenIds: [TOKEN_ID] } },
    { type: "table.set-mat", args: { mat: "desert" } },
    { type: "table.setup", args: { width: 960, depth: 640 } },
    { type: "terrain.set", args: { pieces: [] } },
    { type: "dice.roll", args: { dice: [{ kind: "d6", face: 4 }], target: null, seed: 1 } },
    { type: "units.remove", args: { unitIds: [UNIT_ID] } },
  ];
  const orderedFields = /,"players":\[.*\],"battle":\{.*\},"game":"triumph"\}$/;

  it.each([
    ["players first", [players, setBattle()]],
    ["battle first", [setBattle(), players]],
  ])("keeps the battle through every other command, %s, in the spec's order", (_, setup) => {
    let state = setup.reduce(
      (game, command) => okState(applyCommand(game, command)),
      newTriumphGame(),
    );
    expect(encodeJson(GameStateSchema, state)).toMatch(orderedFields);
    for (const command of others) {
      state = okState(applyCommand(state, command));
      expect(encodeJson(GameStateSchema, state), command.type).toMatch(orderedFields);
    }
    expect(state.battle).toEqual(battle());
  });
});

describe("battle.steps", () => {
  it("[battle.steps#order] lists the order for each choice of late camps", () => {
    expect(LATE_CAMPS.map((lateCamps) => battleSteps({ advantage: "b", lateCamps }))).toEqual([
      ["first-camp", "second-camp", "centre", "army", "rest", "first-turn"],
      ["second-camp", "centre", "army", "rest", "late-first-camp", "first-turn"],
      ["first-camp", "centre", "army", "rest", "late-second-camp", "first-turn"],
      ["centre", "army", "rest", "late-first-camp", "late-second-camp", "first-turn"],
    ]);
  });

  const orders: Record<string, BattleStep[]> = {
    "a:": ["first-camp", "second-camp", "centre", "army", "rest", "first-turn"],
    "a:a": ["first-camp", "centre", "army", "rest", "late-second-camp", "first-turn"],
    "a:b": ["second-camp", "centre", "army", "rest", "late-first-camp", "first-turn"],
    "a:a,b": ["centre", "army", "rest", "late-first-camp", "late-second-camp", "first-turn"],
    "b:": ["first-camp", "second-camp", "centre", "army", "rest", "first-turn"],
    "b:a": ["second-camp", "centre", "army", "rest", "late-first-camp", "first-turn"],
    "b:b": ["first-camp", "centre", "army", "rest", "late-second-camp", "first-turn"],
    "b:a,b": ["centre", "army", "rest", "late-first-camp", "late-second-camp", "first-turn"],
  };
  const choices = ADVANTAGES.flatMap((advantage) =>
    LATE_CAMPS.map((lateCamps) => ({ advantage, lateCamps })),
  );

  it.each(choices)(
    "walks every step with nextStep, advantage $advantage, late camps $lateCamps",
    ({ advantage, lateCamps }) => {
      const steps = orders[`${advantage}:${lateCamps.join()}`] ?? [];
      let current = battle({ advantage, lateCamps, step: steps[0] });
      const walked: BattleStep[] = [current.step];
      while (current.step !== "done") {
        current = { ...current, step: nextStep(current) };
        walked.push(current.step);
      }
      expect(walked).toEqual([...steps, "done"]);
    },
  );

  it.each(ADVANTAGES)("gives each step's side, advantage %s", (advantage) => {
    const other = advantage === "a" ? "b" : "a";
    const sides = (["first-camp", "second-camp", "centre", "army", "rest"] as const).map((step) =>
      stepSide({ advantage, step }),
    );
    expect(sides).toEqual([other, advantage, other, advantage, other]);
    expect(stepSide({ advantage, step: "late-first-camp" })).toBe(other);
    expect(stepSide({ advantage, step: "late-second-camp" })).toBe(advantage);
    expect(stepSide({ advantage, step: "first-turn" })).toBe(advantage);
  });

  const lateCampCases: [Partial<Battle>, Partial<Battle>][] = [
    [
      { advantage: "a", lateCamps: [], step: "first-camp" },
      { lateCamps: ["b"], step: "second-camp" },
    ],
    [
      { advantage: "a", lateCamps: [], step: "second-camp" },
      { lateCamps: ["a"], step: "centre" },
    ],
    [
      { advantage: "a", lateCamps: ["a"], step: "first-camp" },
      { lateCamps: ["a", "b"], step: "centre" },
    ],
    [
      { advantage: "a", lateCamps: ["b"], step: "second-camp" },
      { lateCamps: ["a", "b"], step: "centre" },
    ],
    [{ advantage: "a", lateCamps: ["a", "b"], step: "centre" }, {}],
    [
      { advantage: "b", lateCamps: [], step: "first-camp" },
      { lateCamps: ["a"], step: "second-camp" },
    ],
    [
      { advantage: "b", lateCamps: [], step: "second-camp" },
      { lateCamps: ["b"], step: "centre" },
    ],
    [
      { advantage: "b", lateCamps: ["a"], step: "second-camp" },
      { lateCamps: ["a", "b"], step: "centre" },
    ],
    [
      { advantage: "b", lateCamps: ["b"], step: "first-camp" },
      { lateCamps: ["a", "b"], step: "centre" },
    ],
    [{ advantage: "b", lateCamps: ["a", "b"], step: "centre" }, {}],
  ];

  it.each(lateCampCases)("withLateCamp from %o gives %o", (from, change) => {
    const before = battle(from);
    const after = withLateCamp(before);
    expect(after).toEqual({ ...before, ...change });
    expect(BattleSchema.safeParse(after).success).toBe(true);
  });
});
