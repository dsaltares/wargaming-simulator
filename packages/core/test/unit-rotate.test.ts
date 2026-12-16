import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { CommandResult } from "#/commands/command-result.ts";
import type { Base } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import { standsOverlap } from "#/model/overlap.ts";
import { rotateUnit, turnPoint } from "#/model/placement.ts";
import { NEW_GAME_UNIT_ID, newGame, okState, standAt, tableWithUnits, unitOf } from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const D = "DDDDDDDDDDDDDDDDDDDDD";
const RANK = "RankXXXXXXXXXXXXXXXXX";
const OTHER = "OtherXXXXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };

function turnUnit(unitId: string, facing: number): Command {
  return { type: "unit.rotate", args: { unitId, facing } };
}

function errorCode(result: CommandResult) {
  return result.ok ? undefined : result.error.code;
}

function standOf(state: GameState, id: string) {
  const found = state.stands.find((stand) => stand.id === id);
  if (found === undefined) {
    throw new Error(`missing stand ${id}`);
  }
  return found;
}

const rank = () => ({
  unit: unitOf(RANK, [A, B, C], { type: "close-order", files: 3 }),
  stands: [standAt(A, SQUARE, 0), standAt(B, SQUARE, 25), standAt(C, SQUARE, 50)],
});

describe("turnPoint", () => {
  it("[state.turn-point#quarter] turns (0, 10) about (0, 0) by 900 to (10, 0)", () => {
    expect(turnPoint({ x: 0, y: 10 }, { x: 0, y: 0 }, 900)).toEqual({ x: 10, y: 0 });
  });

  it("turns counter-clockwise for a negative Δ, storing −0 as 0", () => {
    const turned = turnPoint({ x: 0, y: 10 }, { x: 0, y: 0 }, -900);

    expect(turned).toEqual({ x: -10, y: 0 });
    expect(Object.is(turned.y, 0)).toBe(true);
  });
});

describe("unit.rotate", () => {
  it("[state.rotate-unit#regiment] turns the rank about (25, 0) to face 900", () => {
    const s1 = okState(applyCommand(tableWithUnits(rank()), turnUnit(RANK, 900)));

    expect([A, B, C].map((id) => standOf(s1, id).position)).toEqual([
      { x: 25, y: 25 },
      { x: 25, y: 0 },
      { x: 25, y: -25 },
    ]);
    expect([A, B, C].map((id) => standOf(s1, id).facing)).toEqual([900, 900, 900]);
  });

  it("[state.rotate-unit#skirmish] turns A and B about their centre to face 1800", () => {
    const s0 = tableWithUnits({
      unit: unitOf(RANK, [A, B]),
      stands: [standAt(A, ROUND, 0), standAt(B, ROUND, 100)],
    });

    const s1 = okState(applyCommand(s0, turnUnit(RANK, 1800)));

    expect(standOf(s1, A).position).toEqual({ x: 100, y: 0 });
    expect(standOf(s1, B).position).toEqual({ x: 0, y: 0 });
    expect([standOf(s1, A).facing, standOf(s1, B).facing]).toEqual([1800, 1800]);
  });

  it("[state.rotate-unit#contact] stops the rank touching the other unit at about 51°", () => {
    const s0 = tableWithUnits(rank(), {
      unit: unitOf(OTHER, [D]),
      stands: [standAt(D, ROUND, 25, 40)],
    });

    const s1 = okState(applyCommand(s0, turnUnit(RANK, 900)));

    const facing = standOf(s1, A).facing;
    expect(facing).toBeGreaterThanOrEqual(500);
    expect(facing).toBeLessThanOrEqual(513);
    for (const id of [A, B, C]) {
      expect(standsOverlap(standOf(s1, id), standOf(s1, D))).toBe(false);
    }
  });

  it("[state.rotate-unit#errors] rejects facing 3600 and an unknown unit, turning nothing", () => {
    const s0 = newGame();
    const copy = structuredClone(s0);

    const results = [turnUnit(NEW_GAME_UNIT_ID, 3600), turnUnit(RANK, 900)].map((command) =>
      applyCommand(s0, command),
    );

    expect(results.map(errorCode)).toEqual(["invalid-facing", "unit-not-found"]);
    expect(s0.stands[0]?.facing).toBe(0);
    expect(s0).toEqual(copy);
  });

  it("previews the same stands the command produces", () => {
    const s0 = tableWithUnits(rank(), {
      unit: unitOf(OTHER, [D]),
      stands: [standAt(D, ROUND, 25, 40)],
    });

    const preview = rotateUnit(s0, RANK, 900);
    const s1 = okState(applyCommand(s0, turnUnit(RANK, 900)));

    expect(preview).toEqual([A, B, C].map((id) => standOf(s1, id)));
  });
});
