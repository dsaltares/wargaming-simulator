import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import { newGame, regimentOfSeven } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { type TokenDisc, tokenRow } from "#/logic/token-row.ts";

function withTokens(game: GameState, tokens: UnitToken[]): GameState {
  return { ...game, units: game.units.map((unit) => ({ ...unit, tokens })) };
}

function rowOf(game: GameState): TokenDisc[] {
  const [unit] = game.units;
  if (unit === undefined) {
    throw new Error("No unit in the game");
  }
  return tokenRow(unit, game.stands);
}

function expectAt(disc: TokenDisc | undefined, x: number, y: number) {
  expect(disc?.x).toBeCloseTo(x, 1);
  expect(disc?.y).toBeCloseTo(y, 1);
}

const ACTIVATED_AND_PINNED: UnitToken[] = [
  { kind: "activated", count: 1 },
  { kind: "pinned", count: 3 },
];

describe("tokenRow", () => {
  it("[token.discs#row] puts Activated at (-15, -30) and Pinned at (15, -30)", () => {
    const row = rowOf(withTokens(newGame(), ACTIVATED_AND_PINNED));

    expect(row.map(({ kind, count, facing }) => ({ kind, count, facing }))).toEqual([
      { kind: "activated", count: 1, facing: 0 },
      { kind: "pinned", count: 3, facing: 0 },
    ]);
    expectAt(row[0], -15, -30);
    expectAt(row[1], 15, -30);
  });

  it("[token.discs#turned] puts Activated at (-30, 15) and Pinned at (-30, -15) facing east", () => {
    const game = withTokens(newGame(), ACTIVATED_AND_PINNED);
    const turned = { ...game, stands: game.stands.map((stand) => ({ ...stand, facing: 900 })) };

    const row = rowOf(turned);

    expect(row.map(({ facing }) => facing)).toEqual([900, 900]);
    expectAt(row[0], -30, 15);
    expectAt(row[1], -30, -15);
  });

  it("[token.discs#regiment] puts the regiment's only disc at (25, -80)", () => {
    const row = rowOf(withTokens(regimentOfSeven(), [{ kind: "shaken", count: 1 }]));

    expect(row).toHaveLength(1);
    expect(row[0]?.kind).toBe("shaken");
    expectAt(row[0], 25, -80);
  });

  it("[token.discs] gives a unit without tokens no discs", () => {
    expect(rowOf(newGame())).toEqual([]);
  });
});
