import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { type LooseKind, type LooseToken, withLooseTokens } from "#/model/loose-tokens.ts";
import type { TerrainPiece } from "#/model/terrain.ts";
import { NEW_GAME_STAND_ID, newGame, okState, rejectedCode, standAt, unitOf } from "./fixtures.ts";

const STATE_MODEL_EXAMPLE =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const JSON_TEXTS = {
  add: '{"type":"loose.add","args":{"token":{"id":"B1astXq8_Pw3rTz-k7Ld5","kind":"blast","position":{"x":100,"y":0}}}}',
  move: '{"type":"loose.move","args":{"tokenIds":["B1astXq8_Pw3rTz-k7Ld5"],"by":{"x":10,"y":-5}}}',
  setNumber: '{"type":"loose.set-number","args":{"tokenId":"B1astXq8_Pw3rTz-k7Ld5","number":0}}',
  remove: '{"type":"loose.remove","args":{"tokenIds":["B1astXq8_Pw3rTz-k7Ld5"]}}',
};

const A = "LooseAXXXXXXXXXXXXXXX";
const B = "LooseBXXXXXXXXXXXXXXX";
const C = "LooseCXXXXXXXXXXXXXXX";
const M = "LooseMXXXXXXXXXXXXXXX";
const O = "LooseOXXXXXXXXXXXXXXX";
const X = "LooseXXXXXXXXXXXXXXXX";
const UNKNOWN_ID = "BBBBBBBBBBBBBBBBBBBBB";

function token(id: string, kind: LooseKind, x = 0, y = 0): LooseToken {
  return { id, kind, position: { x, y } };
}

function withTokens(...tokens: LooseToken[]): GameState {
  return withLooseTokens(newGame(), tokens);
}

const add = (t: LooseToken): Command => ({ type: "loose.add", args: { token: t } });
const move = (tokenIds: string[], x: number, y: number): Command => ({
  type: "loose.move",
  args: { tokenIds, by: { x, y } },
});
const setNumber = (tokenId: string, number: number): Command => ({
  type: "loose.set-number",
  args: { tokenId, number },
});
const remove = (...tokenIds: string[]): Command => ({ type: "loose.remove", args: { tokenIds } });

function positionOf(state: GameState, id: string) {
  return state.looseTokens?.find((t) => t.id === id)?.position;
}

describe("loose token commands", () => {
  it.each(Object.values(JSON_TEXTS))(
    "[loose.commands#json] decodes and encodes back %s",
    (text) => {
      const decoded = decodeJson(CommandSchema, text);
      if (!decoded.ok) {
        throw new Error(`expected a command, got ${decoded.error.code}`);
      }

      expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
    },
  );

  it.each([
    [JSON_TEXTS.setNumber.replace('"number":0', '"number":100'), "args.number"],
    [JSON_TEXTS.move.replace('"x":10', '"x":1.5'), "args.by.x"],
    [JSON_TEXTS.add.replace('"kind":"blast"', '"kind":"crater"'), "args.token.kind"],
  ])("[loose.commands#invalid] rejects %s at %s", (text, path) => {
    const result = decodeJson(CommandSchema, text);
    expect(result.ok ? undefined : result.error).toEqual({
      code: "invalid-shape",
      path,
      message: expect.stringMatching(/./),
    });
  });
});

describe("loose.add", () => {
  it("[loose.add#append] appends two tokens in order, and two undos give the new game back", () => {
    const s0 = newGame();
    const store = createGameStore(s0);
    const objective = token(O, "objective", 914, -609);
    const blast = token(X, "blast");

    okState(store.dispatch(add(objective)));
    const s2 = okState(store.dispatch(add(blast)));

    expect(s2.looseTokens).toEqual([objective, blast]);
    const { looseTokens: _added, ...rest } = s2;
    expect(rest).toEqual(s0);
    expect(store.undo()).toBe(true);
    expect(store.undo()).toBe(true);
    expect(encodeJson(GameStateSchema, store.getState())).toBe(STATE_MODEL_EXAMPLE);
  });

  it("[loose.add#errors] fails on a token's ID, the stand's ID and a position off the table", () => {
    const s0 = withTokens(token(O, "objective"));

    expect(rejectedCode(s0, add(token(O, "blast", 100, 0)))).toBe("duplicate-id");
    expect(rejectedCode(s0, add(token(NEW_GAME_STAND_ID, "blast", 100, 0)))).toBe("duplicate-id");
    expect(rejectedCode(s0, add(token(X, "blast", 915, 0)))).toBe("off-table");
    expect(s0.looseTokens?.map(({ id }) => id)).toEqual([O]);
  });

  it("fails with invalid-position for a fractional position built in code", () => {
    expect(rejectedCode(newGame(), add(token(X, "blast", 0.5, 0)))).toBe("invalid-position");
  });
});

describe("loose.unique-ids", () => {
  const wood: TerrainPiece = {
    id: O,
    kind: "wood",
    position: { x: 300, y: 0 },
    facing: 0,
    size: { type: "area", outline: "oval", width: 254, depth: 203 },
  };
  const base = { shape: "rect", width: 25, depth: 25 } as const;
  const stand = standAt("StandNewXXXXXXXXXXXXX", base, 300, 0);

  it("[loose.unique-ids#terrain-and-unit] refuses a terrain piece and a unit with a token's ID", () => {
    const s0 = withTokens(token(O, "objective", -300, 0));
    const unit = unitOf(O, [stand.id]);

    expect(rejectedCode(s0, { type: "terrain.add", args: { piece: wood } })).toBe("duplicate-id");
    expect(rejectedCode(s0, { type: "unit.add", args: { unit, stands: [stand] } })).toBe(
      "duplicate-id",
    );
  });

  it("refuses a stand with a token's ID", () => {
    const s0 = withTokens(token(O, "objective", -300, 0));
    const unit = unitOf("UnitNewXXXXXXXXXXXXXX", [O]);

    expect(
      rejectedCode(s0, { type: "unit.add", args: { unit, stands: [{ ...stand, id: O }] } }),
    ).toBe("duplicate-id");
  });
});

describe("loose.move", () => {
  it("[loose.move#clamped] cuts the offset once for every token against the east edge", () => {
    const s0 = withTokens(token(A, "blast", 800, 0), token(B, "fire", 0, 100));

    const s1 = okState(applyCommand(s0, move([A, B], 200, -50)));

    expect(positionOf(s1, A)).toEqual({ x: 914, y: -50 });
    expect(positionOf(s1, B)).toEqual({ x: 114, y: 50 });
  });

  it("[loose.move#over-stand] moves a blast onto the stand, which stays put", () => {
    const s0 = withTokens(token(X, "blast", 100, 0));

    const s1 = okState(applyCommand(s0, move([X], -100, 0)));

    expect(positionOf(s1, X)).toEqual({ x: 0, y: 0 });
    expect(s1.stands).toEqual(s0.stands);
  });

  it.each([
    [[], "invalid-loose-list"],
    [[A, A], "invalid-loose-list"],
    [[A, C], "loose-not-found"],
  ])("[loose.move#errors] moving %j fails with %s and moves nothing", (ids, code) => {
    const s0 = withTokens(token(A, "smoke", 10, 20));

    expect(rejectedCode(s0, move(ids, 5, 5))).toBe(code);
    expect(positionOf(s0, A)).toEqual({ x: 10, y: 20 });
  });

  it("fails with invalid-position for a non-integer offset built in code", () => {
    expect(rejectedCode(withTokens(token(A, "smoke")), move([A], Number.NaN, 0))).toBe(
      "invalid-position",
    );
  });

  it("is one history step", () => {
    const s0 = withTokens(token(A, "smoke"));
    const store = createGameStore(s0);

    okState(store.dispatch(move([A], 10, 10)));

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(s0);
  });
});

describe("loose.set-number", () => {
  it("[loose.set-number#set] sets 5, keeps the game on 5 again, and removes it with 0", () => {
    const s0 = withTokens(token(M, "marker"));

    const s1 = okState(applyCommand(s0, setNumber(M, 5)));
    const s2 = okState(applyCommand(s1, setNumber(M, 5)));
    const s3 = okState(applyCommand(s2, setNumber(M, 0)));

    expect(s1.looseTokens?.[0]?.number).toBe(5);
    expect(s2).toEqual(s1);
    expect(s3.looseTokens?.[0]).not.toHaveProperty("number");
    expect(s3).toEqual(s0);
  });

  it("[loose.set-number#unknown] fails with loose-not-found for an unknown token", () => {
    expect(rejectedCode(newGame(), setNumber(UNKNOWN_ID, 1))).toBe("loose-not-found");
  });

  it("is one history step", () => {
    const s0 = withTokens(token(M, "marker"));
    const store = createGameStore(s0);

    okState(store.dispatch(setNumber(M, 3)));

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(s0);
  });
});

describe("loose.remove", () => {
  it("[loose.remove#two] removes two of three, then the last drops the field", () => {
    const s0 = withTokens(token(A, "blast"), token(B, "fire"), token(C, "smoke"));

    const s1 = okState(applyCommand(s0, remove(A, C)));
    const s2 = okState(applyCommand(s1, remove(B)));

    expect(s1.looseTokens?.map(({ id }) => id)).toEqual([B]);
    expect(s2).not.toHaveProperty("looseTokens");
    expect(encodeJson(GameStateSchema, s2)).toBe(STATE_MODEL_EXAMPLE);
  });

  it.each([
    [[], "invalid-loose-list"],
    [[A, A], "invalid-loose-list"],
    [[A, C], "loose-not-found"],
  ])("[loose.remove#errors] removing %j fails with %s and removes nothing", (ids, code) => {
    const s0 = withTokens(token(A, "rubble"));

    expect(rejectedCode(s0, remove(...ids))).toBe(code);
    expect(s0.looseTokens?.map(({ id }) => id)).toEqual([A]);
  });

  it("is one history step", () => {
    const s0 = withTokens(token(A, "rubble"));
    const store = createGameStore(s0);

    okState(store.dispatch(remove(A)));

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(s0);
  });
});
