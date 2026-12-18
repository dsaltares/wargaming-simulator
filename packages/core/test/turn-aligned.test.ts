import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import { axesAt } from "#/model/formation.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import type { WheelPivot } from "#/model/wheel.ts";
import { okState, standAt, tableWithUnits, unitOf } from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const RANK = "RankXXXXXXXXXXXXXXXXX";
const REGIMENT = "RegimentXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const FILES = 5;
const STAND_IDS = Array.from({ length: 10 }, (_, i) => `S${i + 1}`.padEnd(21, "X"));
const TOLERANCE = 0.1 + 1e-9;

function wheel(unitIds: string[], pivot: WheelPivot, turn: number): Command {
  return { type: "units.wheel", args: { unitIds, pivot, turn } };
}

function turnAboutCentre(unitIds: string[], turn: number): Command {
  return { type: "units.turn", args: { unitIds, turn } };
}

function rotate(unitId: string, facing: number): Command {
  return { type: "unit.rotate", args: { unitId, facing } };
}

function standsOf(state: GameState, ids: readonly string[]): Stand[] {
  return ids.map((id) => {
    const stand = state.stands.find((candidate) => candidate.id === id);
    if (stand === undefined) {
      throw new Error(`missing stand ${id}`);
    }
    return stand;
  });
}

const rank = () =>
  tableWithUnits({
    unit: unitOf(RANK, [A, B, C], { type: "close-order", files: 3 }),
    stands: [standAt(A, SQUARE, 0), standAt(B, SQUARE, 25), standAt(C, SQUARE, 50)],
  });

const regiment = () =>
  tableWithUnits({
    unit: unitOf(REGIMENT, STAND_IDS, { type: "close-order", files: FILES }),
    stands: STAND_IDS.map((id, i) =>
      standAt(id, SQUARE, 25 * (i % FILES), -25 * Math.floor(i / FILES)),
    ),
  });

function offsetError(from: Stand, to: Stand, expected: { x: number; y: number }): number {
  const dx = to.position.x - from.position.x - expected.x;
  const dy = to.position.y - from.position.y - expected.y;
  return Math.max(Math.abs(dx), Math.abs(dy));
}

/** The largest per-axis miss of any stand's offset from its left neighbour or front stand. */
function misalignment(state: GameState): number {
  const stands = standsOf(state, STAND_IDS);
  const { forward, right } = axesAt(stands[0]?.facing ?? 0);
  const alongR = { x: 25 * right.x, y: 25 * right.y };
  const alongBack = { x: -25 * forward.x, y: -25 * forward.y };
  return stands.reduce((worst, stand, i) => {
    const left = i % FILES === 0 ? undefined : stands[i - 1];
    const front = i < FILES ? undefined : stands[i - FILES];
    const leftMiss = left ? offsetError(left, stand, alongR) : 0;
    const frontMiss = front ? offsetError(front, stand, alongBack) : 0;
    return Math.max(worst, leftMiss, frontMiss);
  }, 0);
}

/** The commands, each applied to the start, that leave the regiment out of line. */
function misaligning(commands: Command[]): Command[] {
  const s0 = regiment();
  return commands.filter((command) => misalignment(okState(applyCommand(s0, command))) > TOLERANCE);
}

describe("state.turn-aligned", () => {
  it("[state.turn-aligned#wheel] keeps tenths when a rank wheels 30°", () => {
    const s1 = okState(applyCommand(rank(), wheel([RANK], "right", 300)));

    expect(standsOf(s1, [A, B, C]).map(({ position, facing }) => ({ position, facing }))).toEqual([
      { position: { x: 2.1, y: 32.9 }, facing: 300 },
      { position: { x: 23.8, y: 20.4 }, facing: 300 },
      { position: { x: 45.4, y: 7.9 }, facing: 300 },
    ]);
  });

  it("[state.turn-aligned#sweep] leaves the regiment in line after every wheel", () => {
    const turns = Array.from({ length: 3601 }, (_, i) => i - 1800);

    expect(misaligning(turns.map((turn) => wheel([REGIMENT], "right", turn)))).toEqual([]);
  });

  it("[state.turn-aligned#sweep] leaves the regiment in line after every units.turn", () => {
    const turns = Array.from({ length: 3601 }, (_, i) => i - 1800);

    expect(misaligning(turns.map((turn) => turnAboutCentre([REGIMENT], turn)))).toEqual([]);
  });

  it("[state.turn-aligned#sweep] leaves the regiment in line after every rotate", () => {
    const facings = Array.from({ length: 3600 }, (_, i) => i);

    expect(misaligning(facings.map((facing) => rotate(REGIMENT, facing)))).toEqual([]);
  });

  it("[state.turn-aligned#repeat] keeps the regiment in line through 36 wheels of 77", () => {
    let state = regiment();
    for (let n = 1; n <= 36; n++) {
      state = okState(applyCommand(state, wheel([REGIMENT], "left", 77)));
      expect(misalignment(state), `after wheel ${n}`).toBeLessThanOrEqual(TOLERANCE);
    }

    expect(standsOf(state, STAND_IDS).map((stand) => stand.facing)).toEqual(
      STAND_IDS.map(() => 2772),
    );
  });
});
