import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Command } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import type { Deployment } from "#/model/deployment.ts";
import { gameOf } from "#/model/game-id.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { createEmptyGame } from "#/new-game.ts";
import { newGame, okState, standAt, unitOf } from "./fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const TRIUMPH_GAME_JSON = DEFAULT_GAME_JSON.replace(/\}$/, ',"game":"triumph"}');
const TRIUMPH_TABLE = { width: 960, depth: 640, mat: "grass" } as const;
const UNIT_ID = "UnitXXXXXXXXXXXXXXXXX";
const STAND_ID = "StandXXXXXXXXXXXXXXXX";
const TOKEN_ID = "TokenXXXXXXXXXXXXXXXX";
const LINE_ID = "L1ineXq8_Pw3rTz-k7Ld5";
const DEPLOYMENT: Deployment = {
  zones: [],
  lines: [{ id: LINE_ID, from: { x: -160, y: -320 }, to: { x: -160, y: 320 } }],
};

function newTriumphGame(): GameState {
  return createEmptyGame({ game: "triumph", table: TRIUMPH_TABLE, deployment: DEPLOYMENT });
}

const ADD_UNIT: Command = {
  type: "unit.add",
  args: {
    unit: unitOf(UNIT_ID, [STAND_ID], undefined, "Blades"),
    stands: [standAt(STAND_ID, { shape: "rect", width: 40, depth: 20 }, 0, 200)],
  },
};

const COMMANDS: Command[] = [
  ADD_UNIT,
  { type: "unit.rename", args: { unitId: UNIT_ID, name: "Spears" } },
  { type: "stand.rotate", args: { standId: STAND_ID, facing: 900 } },
  { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 10, y: 0 } } },
  {
    type: "loose.add",
    args: { token: { id: TOKEN_ID, kind: "objective", position: { x: 0, y: 0 } } },
  },
  { type: "loose.remove", args: { tokenIds: [TOKEN_ID] } },
  { type: "table.set-mat", args: { mat: "desert" } },
  { type: "table.setup", args: { width: 960, depth: 640 } },
  { type: "table.setup", args: { width: 960, depth: 640, deployment: DEPLOYMENT } },
  { type: "dice.roll", args: { dice: [{ kind: "d6", face: 4 }], target: null, seed: 1 } },
  { type: "units.remove", args: { unitIds: [UNIT_ID] } },
];

function invalidAt(path: string) {
  return { ok: false, error: { code: "invalid-shape", path, message: expect.stringMatching(/./) } };
}

describe("the game state's pack", () => {
  it("[pack.state#json] decodes a Triumph! game and encodes it back to the same text", () => {
    const decoded = decodeJson(GameStateSchema, TRIUMPH_GAME_JSON);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(gameOf(decoded.value)).toBe("triumph");
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(TRIUMPH_GAME_JSON);
  });

  it.each(["chess", "generic"])("[pack.state#invalid] rejects %s at game", (value) => {
    const text = TRIUMPH_GAME_JSON.replace('"triumph"', `"${value}"`);
    expect(decodeJson(GameStateSchema, text)).toEqual(invalidAt("game"));
  });

  it("[pack.state#undo] keeps a Triumph! game after undo and redo", () => {
    const store = createGameStore(newTriumphGame());
    expect(store.dispatch(ADD_UNIT).ok).toBe(true);
    expect(gameOf(store.getState())).toBe("triumph");

    expect(store.undo()).toBe(true);
    expect(gameOf(store.getState())).toBe("triumph");

    expect(store.redo()).toBe(true);
    expect(gameOf(store.getState())).toBe("triumph");
  });

  it("keeps a Triumph! game after every command, and encodes game last", () => {
    let state = newTriumphGame();
    for (const command of COMMANDS) {
      state = okState(applyCommand(state, command));
      expect(gameOf(state), command.type).toBe("triumph");
      expect(encodeJson(GameStateSchema, state)).toMatch(/,"game":"triumph"\}$/);
    }
  });

  it("treats a state without the field as Generic and encodes it as before", () => {
    expect(gameOf(newGame())).toBe("generic");
    expect(encodeJson(GameStateSchema, newGame())).toBe(DEFAULT_GAME_JSON);
  });
});

describe("createEmptyGame", () => {
  it("gives a Triumph! game its table and deployment and nothing else", () => {
    expect(newTriumphGame()).toEqual({
      table: TRIUMPH_TABLE,
      terrain: [],
      stands: [],
      units: [],
      rolls: [],
      deployment: DEPLOYMENT,
      game: "triumph",
    });
  });

  it("leaves the game key out for a Generic game", () => {
    const game = createEmptyGame({ game: "generic", table: TRIUMPH_TABLE });
    expect(game).not.toHaveProperty("game");
    expect(game).not.toHaveProperty("deployment");
    expect(encodeJson(GameStateSchema, game)).toBe(
      '{"table":{"width":960,"depth":640,"mat":"grass"},"terrain":[],"stands":[],"units":[],"rolls":[]}',
    );
  });
});
