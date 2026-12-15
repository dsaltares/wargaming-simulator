import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/apply-command.ts";
import { encodeJson } from "../src/codec.ts";
import type { Command } from "../src/commands/command.ts";
import type { CommandResult } from "../src/commands/command-result.ts";
import type { Base } from "../src/model/base.ts";
import { type GameState, GameStateSchema, type Stand } from "../src/model/game-state.ts";
import { createNewGame } from "../src/new-game.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };

function stand(id: string, base: Base, x: number): Stand {
  return { id, base, position: { x, y: 0 }, facing: 0 };
}

/** A 6 × 4 ft table holding only the given stands. */
function table(...stands: Stand[]): GameState {
  return { table: { width: 1829, depth: 1219 }, stands };
}

function remove(...standIds: string[]): Command {
  return { type: "stands.remove", args: { standIds } };
}

function okState(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.error.code}`);
  }
  return result.state;
}

function errorCode(result: CommandResult) {
  return result.ok ? undefined : result.error.code;
}

describe("stands.remove", () => {
  it("[state.remove-stands#remove] removing A and C leaves exactly B", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100), stand(C, SQUARE, 200));

    const s1 = okState(applyCommand(s0, remove(A, C)));

    expect(s1.stands.map(({ id }) => id)).toEqual([B]);
    expect(s1.stands[0]).toBe(s0.stands[1]);
  });

  it("keeps the remaining stands in their order", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100), stand(C, SQUARE, 200));

    const s1 = okState(applyCommand(s0, remove(B)));

    expect(s1.stands.map(({ id }) => id)).toEqual([A, C]);
  });

  it("[state.remove-stands#all] removing a new game's stand leaves an empty table", () => {
    const s0 = createNewGame({ newId: () => A });

    const s1 = okState(applyCommand(s0, remove(A)));

    expect(s1.stands).toEqual([]);
    expect(encodeJson(GameStateSchema, s1)).toBe(
      '{"table":{"width":1829,"depth":1219},"stands":[]}',
    );
  });

  it("[state.remove-stands#unknown] fails with stand-not-found and removes nothing", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));
    const copy = structuredClone(s0);

    const result = applyCommand(s0, remove(A, C));

    expect(errorCode(result)).toBe("stand-not-found");
    expect(result).not.toHaveProperty("state");
    expect(s0).toEqual(copy);
  });

  it.each([
    ["an empty list", []],
    ["a repeated ID", [A, A]],
  ])("fails with invalid-stand-list on %s", (_label, ids) => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));

    expect(errorCode(applyCommand(s0, remove(...ids)))).toBe("invalid-stand-list");
  });
});
