import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/apply-command.ts";
import { decodeJson } from "../src/codec.ts";
import { type Command, CommandSchema } from "../src/commands/command.ts";
import type { CommandResult } from "../src/commands/command-result.ts";
import type { Base } from "../src/model/base.ts";
import type { GameState, Stand } from "../src/model/game-state.ts";
import { createNewGame } from "../src/new-game.ts";
import { okState, standAt as stand, tableWith as table } from "./states.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const ORIGINAL = "OOOOOOOOOOOOOOOOOOOOO";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };

function add(added: Stand): Command {
  return { type: "stand.add", args: { stand: added } };
}

function errorCode(result: CommandResult) {
  return result.ok ? undefined : result.error.code;
}

function newGame(): GameState {
  return createNewGame({ newId: () => ORIGINAL });
}

/** Applies the command, expecting the error code and the state left exactly as it was. */
function expectRejected(s0: GameState, command: Command) {
  const copy = structuredClone(s0);
  const result = applyCommand(s0, command);
  expect(result).not.toHaveProperty("state");
  expect(s0).toEqual(copy);
  return errorCode(result);
}

describe("stand.add", () => {
  it("[state.add-stand#add] appends a round stand after the original, exactly as given", () => {
    const s0 = newGame();
    const added = stand(A, { shape: "round", diameter: 32 }, 100, 100, 900);

    const s1 = okState(applyCommand(s0, add(added)));

    expect(s1.stands).toHaveLength(2);
    expect(s1.stands[0]).toBe(s0.stands[0]);
    expect(s1.stands[1]).toEqual({
      id: A,
      base: { shape: "round", diameter: 32 },
      position: { x: 100, y: 100 },
      facing: 900,
    });
    expect(s0.stands).toHaveLength(1);
  });

  it("[state.add-stand#duplicate] fails with duplicate-id and keeps one stand", () => {
    const s0 = table(stand(A, SQUARE, 0));

    expect(expectRejected(s0, add(stand(A, ROUND, 300)))).toBe("duplicate-id");
    expect(s0.stands).toHaveLength(1);
  });

  it("[state.add-stand#off-table] fails with off-table past the x limit of 885", () => {
    const s0 = newGame();
    const big: Base = { shape: "round", diameter: 60 };

    expect(expectRejected(s0, add(stand(A, big, 900)))).toBe("off-table");
    expect(s0.stands).toHaveLength(1);
    expect(okState(applyCommand(s0, add(stand(A, big, 885)))).stands).toHaveLength(2);
  });

  it("[state.add-stand#invalid-base] fails with invalid-base on a zero width", () => {
    const zero = { shape: "rect", width: 0, depth: 25 } as const;

    expect(expectRejected(newGame(), add(stand(A, zero, 300)))).toBe("invalid-base");
  });

  it.each<[string, Base]>([
    ["a fractional width", { shape: "rect", width: 25.5, depth: 25 }],
    ["a negative diameter", { shape: "round", diameter: -25 }],
    ["an infinite depth", { shape: "oval", width: 30, depth: Number.POSITIVE_INFINITY }],
  ])("fails with invalid-base on %s", (_label, base) => {
    expect(expectRejected(newGame(), add(stand(A, base, 300)))).toBe("invalid-base");
  });

  it.each([
    ["a fractional x", 300.5, 0],
    ["a NaN y", 300, Number.NaN],
  ])("fails with invalid-position on %s", (_label, x, y) => {
    expect(expectRejected(newGame(), add(stand(A, ROUND, x, y)))).toBe("invalid-position");
  });

  it.each([3600, -1, 450.5])("fails with invalid-facing on facing %s", (facing) => {
    expect(expectRejected(newGame(), add(stand(A, ROUND, 300, 0, facing)))).toBe("invalid-facing");
  });

  it("checks the ID first, then the base, the position and the facing", () => {
    const s0 = table(stand(A, SQUARE, 0));
    const zero = { shape: "rect", width: 0, depth: 25 } as const;

    expect(expectRejected(s0, add(stand(A, zero, 0.5, 0, -1)))).toBe("duplicate-id");
    expect(expectRejected(s0, add(stand(B, zero, 0.5, 0, -1)))).toBe("invalid-base");
    expect(expectRejected(s0, add(stand(B, ROUND, 0.5, 0, -1)))).toBe("invalid-position");
    expect(expectRejected(s0, add(stand(B, ROUND, 2000, 0, -1)))).toBe("invalid-facing");
    expect(expectRejected(s0, add(stand(B, ROUND, 2000, 0)))).toBe("off-table");
  });

  it("fails with stand-overlap rather than off-table only once the base is on the table", () => {
    const s0 = table(stand(A, SQUARE, 902));

    expect(expectRejected(s0, add(stand(B, SQUARE, 903)))).toBe("off-table");
    expect(expectRejected(s0, add(stand(B, SQUARE, 900)))).toBe("stand-overlap");
  });

  it("decodes a stand.add command with the whole stand", () => {
    const text =
      '{"type":"stand.add","args":{"stand":{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"oval","width":35,"depth":60},"position":{"x":10,"y":-5},"facing":900}}}';

    const decoded = decodeJson(CommandSchema, text);

    expect(decoded).toEqual({
      ok: true,
      value: add(stand(A, { shape: "oval", width: 35, depth: 60 }, 10, -5, 900)),
    });
  });
});
