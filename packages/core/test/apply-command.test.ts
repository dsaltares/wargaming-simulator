import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { clampStandPosition, roundMm, roundPosition } from "#/model/clamp.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { newGame, okState, NEW_GAME_STAND_ID as STAND_ID, unitId, unitOf } from "./fixtures.ts";

function move(x: number, y: number, standId = STAND_ID): Command {
  return { type: "stand.move", args: { standId, to: { x, y } } };
}

function positionAfter(state: GameState, command: Command) {
  return okState(applyCommand(state, command)).stands[0]?.position;
}

describe("stand.move", () => {
  it("[state.move-stand#inside] centres the stand at (300, -200)", () => {
    expect(positionAfter(newGame(), move(300, -200))).toEqual({ x: 300, y: -200 });
  });

  it("[state.move-stand#clamp-east] clamps (2000, 100) to (902, 100)", () => {
    expect(positionAfter(newGame(), move(2000, 100))).toEqual({ x: 902, y: 100 });
  });

  it("[state.move-stand#clamp-corner] clamps (-5000, -5000) to (-902, -597)", () => {
    expect(positionAfter(newGame(), move(-5000, -5000))).toEqual({ x: -902, y: -597 });
  });

  it("[state.move-stand#edge-exact] keeps (902, 597) as is", () => {
    expect(positionAfter(newGame(), move(902, 597))).toEqual({ x: 902, y: 597 });
  });

  it("leaves other stands and the table shared and untouched", () => {
    const other = { ...newGame().stands[0], id: "BBBBBBBBBBBBBBBBBBBBB" } as GameState["stands"][0];
    const s0: GameState = {
      ...newGame(),
      stands: [...newGame().stands, other],
      units: [...newGame().units, unitOf(unitId(1), [other.id])],
    };

    const s1 = okState(applyCommand(s0, move(10, 20)));

    expect(s1.stands[1]).toBe(other);
    expect(s1.table).toBe(s0.table);
    expect(s1.stands[0]?.base).toBe(s0.stands[0]?.base);
  });
});

describe("integers", () => {
  it("[state.integers#non-integer-command] rejects (300.45, 0) with invalid-position", () => {
    const s0 = newGame();

    const result = applyCommand(s0, move(300.45, 0));

    expect(result).toEqual({
      ok: false,
      error: { code: "invalid-position", message: expect.stringMatching(/./) },
    });
    expect(s0.stands[0]?.position).toEqual({ x: 0, y: 0 });
  });

  it("[state.integers#decode] fails to decode a fractional position at stands.0.position.x", () => {
    const text = encodeJson(GameStateSchema, newGame()).replace('"x":0', '"x":12.55');

    expect(decodeJson(GameStateSchema, text)).toEqual({
      ok: false,
      error: {
        code: "invalid-shape",
        path: "stands.0.position.x",
        message: expect.stringMatching(/./),
      },
    });
  });

  it("[state.integers#clamp-round] rounds clamped half millimetres with Math.round", () => {
    const game = newGame();
    const s0: GameState = {
      ...game,
      stands: game.stands.map((s) => ({ ...s, base: { shape: "rect", width: 24, depth: 24 } })),
    };

    const s1 = okState(applyCommand(s0, move(2000, 0)));
    const s2 = okState(applyCommand(s1, move(-2000, 0)));

    expect(s1.stands[0]?.position).toEqual({ x: 903, y: 0 });
    expect(s2.stands[0]?.position).toEqual({ x: -902, y: 0 });
  });

  it("[state.integers#negative-zero] stores x = -0 as 0", () => {
    const position = positionAfter(newGame(), move(-0, 5));

    expect(Object.is(position?.x, 0)).toBe(true);
    expect(position?.y).toBe(5);
  });

  it("[state.integers#tenths] keeps (300.4, -0.1) and encodes it as written", () => {
    const s1 = okState(applyCommand(newGame(), move(300.4, -0.1)));

    expect(s1.stands[0]?.position).toEqual({ x: 300.4, y: -0.1 });
    expect(encodeJson(GameStateSchema, s1)).toContain('"position":{"x":300.4,"y":-0.1}');
    expect(decodeJson(GameStateSchema, encodeJson(GameStateSchema, s1))).toEqual({
      ok: true,
      value: s1,
    });
  });

  it("roundPosition rounds to 0.1 mm, halves toward +∞, and never returns -0", () => {
    expect(roundPosition(17.677669)).toBe(17.7);
    expect(roundPosition(12.25)).toBe(12.3);
    expect(roundPosition(-12.25)).toBe(-12.2);
    expect(roundPosition(0.1 + 0.2)).toBe(0.3);
    expect(Object.is(roundPosition(-0.04), 0)).toBe(true);
  });

  it("roundMm rounds halves toward +∞ and never returns -0", () => {
    expect(roundMm(902.5)).toBe(903);
    expect(roundMm(-902.5)).toBe(-902);
    expect(Object.is(roundMm(-0.4), 0)).toBe(true);
  });

  it("clampStandPosition is the clamping the command applies", () => {
    const game = newGame();
    const stand = game.stands[0] as GameState["stands"][0];

    expect(clampStandPosition(game.table, stand, { x: 2000, y: -2000 })).toEqual({
      x: 902,
      y: -597,
    });
  });
});

describe("serialization", () => {
  it("[state.serializable#state-roundtrip] a moved game survives JSON", () => {
    const state = okState(applyCommand(newGame(), move(120, -33)));

    const decoded = decodeJson(GameStateSchema, encodeJson(GameStateSchema, state));

    expect(decoded).toEqual({ ok: true, value: state });
  });

  it("[state.serializable#command-roundtrip] a decoded command applies like the original", () => {
    const command = move(300, -200);
    const decoded = decodeJson(CommandSchema, encodeJson(CommandSchema, command));
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }

    expect(applyCommand(newGame(), decoded.value)).toEqual(applyCommand(newGame(), command));
  });
});

describe("purity", () => {
  it("[state.commands#immutable] leaves the previous state untouched", () => {
    const s0 = newGame();
    const copy = structuredClone(s0);

    const s1 = okState(applyCommand(s0, move(300, -200)));

    expect(s1.stands[0]?.position).toEqual({ x: 300, y: -200 });
    expect(s0).toEqual(copy);
    expect(s0.stands[0]?.position).toEqual({ x: 0, y: 0 });
  });

  it("[state.commands#deterministic] gives equal results for the same input", () => {
    const s0 = newGame();
    const command = move(2000, -33);

    expect(applyCommand(s0, command)).toEqual(applyCommand(s0, command));
  });
});

describe("command errors", () => {
  it("[state.command-errors#unknown-stand] fails with stand-not-found and no new state", () => {
    const result = applyCommand(newGame(), move(10, 10, "AAAAAAAAAAAAAAAAAAAAA"));

    expect(result).toEqual({
      ok: false,
      error: { code: "stand-not-found", message: expect.stringMatching(/./) },
    });
    expect(result).not.toHaveProperty("state");
  });

  it("[state.command-errors#non-finite] fails with invalid-position on NaN and Infinity", () => {
    const s0 = newGame();

    for (const x of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = applyCommand(s0, move(x, 10));
      expect(result.ok ? undefined : result.error.code).toBe("invalid-position");
      expect(result).not.toHaveProperty("state");
    }
    expect(s0.stands[0]?.position).toEqual({ x: 0, y: 0 });
  });
});
