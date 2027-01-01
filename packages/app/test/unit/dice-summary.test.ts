import type { Die, Roll } from "@wargaming/core/model/dice.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { faceCounts, logLine, rollSummary } from "#/logic/dice-summary.ts";
import { createAppStore } from "#/shell/app-store.ts";

function d6s(...faces: number[]): Die[] {
  return faces.map((face) => ({ kind: "d6", face }) as Die);
}

function roll(dice: Die[], target: number | null = null, reroll: Roll["reroll"] = null): Roll {
  return { dice, target, reroll } as Roll;
}

describe("rollSummary", () => {
  it("[dice.summary#pool] counts successes and totals a pool against a target", () => {
    const pool = roll(d6s(1, 2, 3, 4, 5, 6, 6, 4, 2, 1), 4);
    expect(rollSummary(pool)).toBe("10 D6 · 4+: 5 successes · total 34");
  });

  it("[dice.summary#one-success] says success for one", () => {
    expect(rollSummary(roll(d6s(6, 1), 6))).toBe("2 D6 · 6+: 1 success · total 7");
  });

  it("[dice.summary#mixed] lists each kind, the total and each special die", () => {
    const mixed = roll([
      { kind: "d3", face: 5 },
      { kind: "artillery", face: 6 },
      { kind: "scatter", face: 1, heading: 1355 },
    ]);
    expect(rollSummary(mixed)).toBe(
      "1 D3, 1 Artillery, 1 Scatter · total 3 · Artillery Misfire · Scatter Hit! 136°",
    );
  });

  it("[dice.summary#wrap] shows a heading that rounds to 360° as 0°", () => {
    expect(rollSummary(roll([{ kind: "scatter", face: 3, heading: 3597 }]))).toBe(
      "1 Scatter · Scatter 0°",
    );
  });

  it("orders kinds D6, D3, Artillery, Scatter whatever the dice order", () => {
    const shuffled = roll([
      { kind: "scatter", face: 2, heading: 0 },
      { kind: "artillery", face: 1 },
      { kind: "d3", face: 1 },
      { kind: "d6", face: 3 },
    ]);
    expect(rollSummary(shuffled)).toBe(
      "1 D6, 1 D3, 1 Artillery, 1 Scatter · total 4 · Scatter 0° · Artillery 2",
    );
  });

  it("leaves out successes with a target but no D6", () => {
    expect(rollSummary(roll([{ kind: "d3", face: 2 }], 4))).toBe("1 D3 · total 1");
  });
});

describe("logLine", () => {
  it("labels a fresh roll Roll", () => {
    expect(logLine(roll(d6s(2, 5), 4), 1)).toBe("1. Roll: 2 D6 · 4+: 1 success · total 7");
  });

  it("labels a reroll of failures with its count", () => {
    const reroll = roll(d6s(2, 5), 4, { which: "failed", indices: [0] });
    expect(logLine(reroll, 2)).toBe("2. Reroll failed (1): 2 D6 · 4+: 1 success · total 7");
  });

  it("labels a reroll of successes with its count", () => {
    const reroll = roll(d6s(4, 5, 1), 4, { which: "successes", indices: [0, 1] });
    expect(logLine(reroll, 3)).toBe("3. Reroll successes (2): 3 D6 · 4+: 2 successes · total 10");
  });
});

describe("the roll log's lines", () => {
  it("[dice.log#undo] undo and redo move the log's top line", () => {
    const store = createAppStore(createNewGame());
    const top = () => {
      const { rolls } = store.getState();
      const latest = rolls.at(-1);
      return latest === undefined ? null : logLine(latest, rolls.length);
    };
    store.dispatch({ type: "dice.roll", args: { dice: d6s(2, 5), target: 4, seed: 7 } });
    store.dispatch({ type: "dice.reroll", args: { which: "failed", faces: [6], seed: 3 } });
    store.dispatch({
      type: "dice.roll",
      args: { dice: [{ kind: "artillery", face: 4 }], target: null, seed: 7 },
    });
    expect(top()).toBe("3. Roll: 1 Artillery · Artillery 8");

    store.undo();
    expect(top()).toBe("2. Reroll failed (1): 2 D6 · 4+: 2 successes · total 11");

    store.redo();
    expect(top()).toBe("3. Roll: 1 Artillery · Artillery 8");
  });
});

describe("faceCounts", () => {
  it("counts every D6 and D3 value", () => {
    const counts = faceCounts(
      roll([...d6s(1, 2, 3, 4, 5, 6, 6, 4, 2, 1), { kind: "d3", face: 3 }]),
    );
    expect(counts).toEqual([
      {
        kind: "d6",
        counts: [
          { label: "1s", count: 2 },
          { label: "2s", count: 2 },
          { label: "3s", count: 1 },
          { label: "4s", count: 2 },
          { label: "5s", count: 1 },
          { label: "6s", count: 2 },
        ],
      },
      {
        kind: "d3",
        counts: [
          { label: "1s", count: 0 },
          { label: "2s", count: 1 },
          { label: "3s", count: 0 },
        ],
      },
    ]);
  });

  it("gives no row for a kind not in the roll", () => {
    expect(faceCounts(roll([{ kind: "artillery", face: 2 }]))).toEqual([]);
    expect(faceCounts(roll(d6s(3))).map((row) => row.kind)).toEqual(["d6"]);
  });
});
