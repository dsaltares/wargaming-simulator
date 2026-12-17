import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { CommandSchema } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import { type TokenKind, type UnitToken, UnitTokensSchema } from "#/model/tokens.ts";
import type { Unit } from "#/model/unit.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  rejectedCode,
  standAt,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const UNKNOWN_ID = "BBBBBBBBBBBBBBBBBBBBB";
const STATE_MODEL_EXAMPLE =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';

function decodeError(text: string) {
  const result = decodeJson(CommandSchema, text);
  return result.ok ? undefined : result.error;
}

function setToken(unitId: string, kind: TokenKind, count: number) {
  return { type: "unit.set-token", args: { unitId, kind, count } } as const;
}

function setWounds(standId: string, wounds: number) {
  return { type: "stand.set-wounds", args: { standId, wounds } } as const;
}

function unitTokens(state: ReturnType<typeof newGame>, unitId = NEW_GAME_UNIT_ID) {
  return state.units.find(({ id }) => id === unitId)?.tokens;
}

const JSON_TEXTS = {
  setToken:
    '{"type":"unit.set-token","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","kind":"pinned","count":2}}',
  setWounds: '{"type":"stand.set-wounds","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","wounds":0}}',
  clear: '{"type":"tokens.clear","args":{"kind":"activated"}}',
};

describe("token commands", () => {
  it.each(Object.values(JSON_TEXTS))(
    "[token.commands#json] decodes and encodes back %s",
    (text) => {
      const decoded = decodeJson(CommandSchema, text);
      if (!decoded.ok) {
        throw new Error(`expected a command, got ${decoded.error.code}`);
      }

      expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
    },
  );

  it.each([
    [JSON_TEXTS.setToken.replace('"count":2', '"count":100'), "args.count"],
    [JSON_TEXTS.setWounds.replace('"wounds":0', '"wounds":-1'), "args.wounds"],
    [JSON_TEXTS.clear.replace('"activated"', '"stunned"'), "args.kind"],
  ])("[token.commands#invalid] rejects %s at %s", (text, path) => {
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path,
      message: expect.stringMatching(/./),
    });
  });
});

describe("unit.set-token", () => {
  function addedGame() {
    const s0 = newGame();
    const s1 = okState(applyCommand(s0, setToken(NEW_GAME_UNIT_ID, "pinned", 2)));
    return { s0, s2: okState(applyCommand(s1, setToken(NEW_GAME_UNIT_ID, "activated", 1))) };
  }

  it("[token.set-token#add] keeps the tokens in catalogue order and changes nothing else", () => {
    const { s0, s2 } = addedGame();

    expect(encodeJson(UnitTokensSchema, unitTokens(s2) ?? [])).toBe(
      '[{"kind":"activated","count":1},{"kind":"pinned","count":2}]',
    );
    expect(s2.table).toBe(s0.table);
    expect(s2.stands).toBe(s0.stands);
    expect(s2.rolls).toBe(s0.rolls);
  });

  it("[token.set-token#remove] removes the field with the last token", () => {
    const { s2 } = addedGame();

    const s3 = okState(applyCommand(s2, setToken(NEW_GAME_UNIT_ID, "pinned", 0)));
    const s4 = okState(applyCommand(s3, setToken(NEW_GAME_UNIT_ID, "activated", 0)));

    expect(encodeJson(UnitTokensSchema, unitTokens(s3) ?? [])).toBe(
      '[{"kind":"activated","count":1}]',
    );
    expect(s4.units[0]).not.toHaveProperty("tokens");
    expect(encodeJson(GameStateSchema, s4)).toBe(STATE_MODEL_EXAMPLE);
  });

  it("[token.set-token#unknown] fails with unit-not-found for an unknown unit", () => {
    expect(rejectedCode(newGame(), setToken(UNKNOWN_ID, "pinned", 1))).toBe("unit-not-found");
  });

  it("sets the count the unit already has without failing", () => {
    const { s2 } = addedGame();

    expect(okState(applyCommand(s2, setToken(NEW_GAME_UNIT_ID, "pinned", 2)))).toEqual(s2);
  });
});

describe("stand.set-wounds", () => {
  it("[token.set-wounds#set] wounds a stand held in a close-order regiment", () => {
    const s0 = regimentOfSeven();
    const s5 = REGIMENT_STAND_IDS[4] ?? "";

    const s1 = okState(applyCommand(s0, setWounds(s5, 3)));
    const s2 = okState(applyCommand(s1, setWounds(s5, 0)));

    for (const [index, stand] of s1.stands.entries()) {
      expect(stand.position).toEqual(s0.stands[index]?.position);
      expect(stand.facing).toBe(s0.stands[index]?.facing);
      expect(stand.wounds).toBe(stand.id === s5 ? 3 : undefined);
    }
    expect(s2.stands.find(({ id }) => id === s5)).not.toHaveProperty("wounds");
    expect(s2).toEqual(s0);
  });

  it("[token.set-wounds#unknown] fails with stand-not-found for an unknown stand", () => {
    expect(rejectedCode(newGame(), setWounds(UNKNOWN_ID, 1))).toBe("stand-not-found");
  });

  it("sets the wounds the stand already has without failing", () => {
    const s1 = okState(applyCommand(regimentOfSeven(), setWounds(REGIMENT_STAND_IDS[0] ?? "", 2)));

    expect(okState(applyCommand(s1, setWounds(REGIMENT_STAND_IDS[0] ?? "", 2)))).toEqual(s1);
  });
});

describe("tokens.clear", () => {
  const Base = { shape: "rect", width: 25, depth: 25 } as const;

  function unitWith(
    name: string,
    tokens: UnitToken[],
  ): { unit: Unit; stands: ReturnType<typeof standAt>[] } {
    const id = name.padEnd(21, "X");
    const standId = `${name}stand`.padEnd(21, "X");
    return {
      unit: { ...unitOf(id, [standId]), tokens },
      stands: [standAt(standId, Base, name.charCodeAt(0) * 100 - 6500)],
    };
  }

  function threeUnits() {
    return tableWithUnits(
      unitWith("A", [
        { kind: "activated", count: 1 },
        { kind: "pinned", count: 2 },
      ]),
      unitWith("B", [{ kind: "activated", count: 1 }]),
      unitWith("C", [{ kind: "shaken", count: 1 }]),
    );
  }

  it("[token.clear#all] clears Activated from every unit in one undoable step", () => {
    const s0 = threeUnits();
    const store = createGameStore(s0);

    const s1 = okState(store.dispatch({ type: "tokens.clear", args: { kind: "activated" } }));

    const [a, b, c] = s1.units;
    expect(a?.tokens).toEqual([{ kind: "pinned", count: 2 }]);
    expect(b).not.toHaveProperty("tokens");
    expect(c).toBe(s0.units[2]);
    expect(store.undo()).toBe(true);
    expect(store.getState().units[0]?.tokens).toEqual([
      { kind: "activated", count: 1 },
      { kind: "pinned", count: 2 },
    ]);
    expect(store.getState().units[1]?.tokens).toEqual([{ kind: "activated", count: 1 }]);
  });

  it("[token.clear#none] succeeds and changes nothing when no unit has the kind", () => {
    const s0 = newGame();

    expect(okState(applyCommand(s0, { type: "tokens.clear", args: { kind: "fleeing" } }))).toEqual(
      s0,
    );
  });
});
