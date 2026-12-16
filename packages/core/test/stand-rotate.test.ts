import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import { standsOverlap } from "#/model/overlap.ts";
import { createNewGame as newGame } from "#/new-game.ts";
import {
  okState,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  standAt as stand,
  tableWith as table,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const WIDE: Base = { shape: "rect", width: 40, depth: 20 };
const SMALL_ROUND: Base = { shape: "round", diameter: 20 };

function turn(standId: string, facing: number): Command {
  return { type: "stand.rotate", args: { standId, facing } };
}

function standOf(state: GameState, id: string) {
  const found = state.stands.find((s) => s.id === id);
  if (found === undefined) {
    throw new Error(`missing stand ${id}`);
  }
  return found;
}

const atEdge = () => table(stand(A, SQUARE, 902));
const besideB = () => table(stand(A, WIDE, 0), stand(B, SMALL_ROUND, 0, 25));

describe("stand.rotate", () => {
  it("[state.rotate-stand#free] turns a new game's stand to 450 about its centre", () => {
    const s0 = newGame();
    const id = s0.stands[0]?.id ?? "";

    const s1 = okState(applyCommand(s0, turn(id, 450)));

    expect(standOf(s1, id).facing).toBe(450);
    expect(standOf(s1, id).position).toEqual({ x: 0, y: 0 });
  });

  it("[state.rotate-stand#edge-clockwise] stops at 23 against the table edge", () => {
    const s1 = okState(applyCommand(atEdge(), turn(A, 450)));

    expect(standOf(s1, A).facing).toBe(23);
    expect(standOf(s1, A).position).toEqual({ x: 902, y: 0 });
  });

  it("[state.rotate-stand#edge-counter] turns counter-clockwise to 3577", () => {
    const s1 = okState(applyCommand(atEdge(), turn(A, 3150)));

    expect(standOf(s1, A).facing).toBe(3577);
  });

  it("[state.rotate-stand#half-turn] reaches 1800 through off-table facings", () => {
    const s1 = okState(applyCommand(atEdge(), turn(A, 1800)));

    expect(standOf(s1, A).facing).toBe(1800);
  });

  it("[state.rotate-stand#contact] stops touching B at about 37°", () => {
    const s1 = okState(applyCommand(besideB(), turn(A, 900)));

    expect(standOf(s1, A).facing).toBeGreaterThanOrEqual(368);
    expect(standOf(s1, A).facing).toBeLessThanOrEqual(372);
    expect(standsOverlap(standOf(s1, A), standOf(s1, B))).toBe(false);
  });

  it("[state.rotate-stand#through] reaches 1800 through facings that overlap B", () => {
    const s1 = okState(applyCommand(besideB(), turn(A, 1800)));

    expect(standOf(s1, A).facing).toBe(1800);
  });

  it.each([3600, 45.5])("[state.rotate-stand#invalid] rejects facing %s", (facing) => {
    const s0 = newGame();
    const id = s0.stands[0]?.id ?? "";

    const result = applyCommand(s0, turn(id, facing));

    expect(result.ok ? undefined : result.error.code).toBe("invalid-facing");
    expect(standOf(s0, id).facing).toBe(0);
  });

  it("[state.rotate-stand#close-order] refuses S1 of the regiment and turns no stand", () => {
    const s0 = regimentOfSeven();
    const [s1] = REGIMENT_STAND_IDS;

    const result = applyCommand(s0, turn(s1 ?? "", 900));

    expect(result.ok ? undefined : result.error.code).toBe("stand-in-close-order");
    expect(s0.stands.every(({ facing }) => facing === 0)).toBe(true);
    expect(s0).toEqual(regimentOfSeven());
  });

  it("[state.rotate-stand#unknown] fails with stand-not-found", () => {
    const result = applyCommand(newGame(), turn(A, 450));

    expect(result.ok ? undefined : result.error.code).toBe("stand-not-found");
  });
});
