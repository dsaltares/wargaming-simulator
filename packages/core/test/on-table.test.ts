import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/apply-command.ts";
import type { Command } from "../src/commands/command.ts";
import type { Base } from "../src/model/base.ts";
import { onTableLimits } from "../src/model/clamp.ts";
import { footprint } from "../src/model/footprint.ts";
import type { GameState } from "../src/model/game-state.ts";
import { okState, standAt, tableWith } from "./states.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";

function move(x: number, y: number): Command {
  return { type: "stand.move", args: { standId: A, to: { x, y } } };
}

function positionAfter(state: GameState, command: Command) {
  return okState(applyCommand(state, command)).stands[0]?.position;
}

describe("on-table limits at the stand's facing", () => {
  it("[state.on-table#rotated-rect] a 40 × 20 rect facing 900 moved to (2000, 0) stops at (905, 0)", () => {
    const s0 = tableWith(standAt(A, { shape: "rect", width: 40, depth: 20 }, 0, 0, 900));

    expect(positionAfter(s0, move(2000, 0))).toEqual({ x: 905, y: 0 });
  });

  it("[state.on-table#round-corner] a 60 mm round base moved to (-5000, 5000) stops at (-884, 580)", () => {
    const s0 = tableWith(standAt(A, { shape: "round", diameter: 60 }, 0, 0));

    expect(positionAfter(s0, move(-5000, 5000))).toEqual({ x: -884, y: 580 });
  });

  it("[state.on-table#oval-diagonal] a 35 × 60 oval facing 450 moved to (2000, 0) stops at (890, 0)", () => {
    const s0 = tableWith(standAt(A, { shape: "oval", width: 35, depth: 60 }, 0, 0, 450));

    expect(positionAfter(s0, move(2000, 0))).toEqual({ x: 890, y: 0 });
  });

  it.each([0, 150, 300, 450, 900, 1234, 1800, 2700, 3599])(
    "a rect's limits keep every corner of its footprint on the table at facing %i",
    (facing) => {
      const base: Base = { shape: "rect", width: 40, depth: 20 };
      const { table } = tableWith();
      const limits = onTableLimits(table, base, facing);
      const corners = [
        [limits.minX, limits.minY],
        [limits.maxX, limits.maxY],
      ].flatMap(([x = 0, y = 0]) => {
        const shape = footprint(standAt(A, base, x, y, facing));
        return shape.kind === "polygon" ? shape.points : [];
      });

      expect(corners).toHaveLength(8);
      for (const { x, y } of corners) {
        expect(Math.abs(x)).toBeLessThanOrEqual(table.width / 2 + 0.5);
        expect(Math.abs(y)).toBeLessThanOrEqual(table.depth / 2 + 0.5);
      }
    },
  );
});
