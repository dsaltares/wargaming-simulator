import type { GameState } from "@wargaming/core/model/game-state.ts";
import { newGame, standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { defaultUnitName } from "#/logic/unit-names.ts";

/** One lone stand per name, each in its own unit with that name. */
function gameWithUnitsNamed(...names: string[]): GameState {
  const stands = names.map((_, index) =>
    standAt(`S${String(index).padStart(20, "0")}`, { shape: "round", diameter: 25 }, index * 100),
  );
  const game = tableWith(...stands);
  return {
    ...game,
    units: game.units.map((unit, index) => ({ ...unit, name: names[index] ?? "" })),
  };
}

describe("defaultUnitName", () => {
  it('[unit.default-name#gap] offers "Unit 2" beside "Unit 1", "Unit 3" and "Skinks"', () => {
    expect(defaultUnitName(gameWithUnitsNamed("Unit 1", "Unit 3", "Skinks"))).toBe("Unit 2");
  });

  it('offers "Unit 1" on an empty table', () => {
    expect(defaultUnitName(tableWith())).toBe("Unit 1");
  });

  it('offers "Unit 2" in a new game', () => {
    expect(defaultUnitName(newGame())).toBe("Unit 2");
  });

  it("matches names exactly", () => {
    expect(defaultUnitName(gameWithUnitsNamed("unit 1", "Unit 01", "Unit 1 "))).toBe("Unit 1");
  });
});
