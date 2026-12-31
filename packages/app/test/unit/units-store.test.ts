import { startHistory } from "@wargaming/core/history.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { formatDistance, UNITS_STORAGE_KEY } from "#/logic/units.ts";
import { createUnitsStore } from "#/renderer/units-store.ts";
import { createAppStore } from "#/shell/app-store.ts";

function storage(text: string) {
  const writes: string[] = [];
  return {
    writes,
    get: () => ({
      getItem: (key: string) => (key === UNITS_STORAGE_KEY ? text : null),
      setItem: (_key: string, value: string) => {
        writes.push(value);
      },
    }),
  };
}

describe("the units store", () => {
  it("[pack.units] reads MU in a Triumph! game and the stored choice in a Generic one", () => {
    const game = createAppStore(newGameFor(PACKS.triumph, nanoid));
    const { get, writes } = storage('"cm"');
    const units = createUnitsStore(game, get);

    expect([units.getState().units, units.getState().choice]).toEqual(["mu", "cm"]);
    game.replace(createNewGame());
    expect([units.getState().units, units.getState().choice]).toEqual(["cm", "cm"]);
    expect(writes).toEqual([]);
  });

  it("[pack.follow#load] a new Generic game after a Triumph! game is in the stored centimetres again", () => {
    const game = createAppStore(createNewGame());
    const units = createUnitsStore(game, storage('"cm"').get);
    const load = (initial: GameState) =>
      game.load({ history: startHistory(initial), states: [initial] });

    load(newGameFor(PACKS.triumph, nanoid));
    expect(units.getState()).toEqual({ units: "mu", choice: "cm" });
    load(newGameFor(PACKS.generic, nanoid));
    expect(units.getState()).toEqual({ units: "cm", choice: "cm" });
  });

  it('[measure.units] choosing Centimetres tells the labels, and 110 mm goes from 4.3" to 11.0 cm', () => {
    const units = createUnitsStore(createAppStore(createNewGame()), storage('"in"').get);
    const seen = [formatDistance(110, units.getState().units)];
    units.subscribe(() => seen.push(formatDistance(110, units.getState().units)));

    units.setUnits("cm");

    expect(seen).toEqual(['4.3"', "11.0 cm"]);
  });

  it("[pack.follow] notifies when the game changes what the units are, and only then", () => {
    const game = createAppStore(createNewGame());
    const units = createUnitsStore(game, storage('"in"').get);
    let calls = 0;
    const unsubscribe = units.subscribe(() => {
      calls += 1;
    });

    game.replace(createNewGame());
    expect(calls).toBe(0);
    game.replace(newGameFor(PACKS.triumph, nanoid));
    expect(calls).toBe(1);
    game.replace(createNewGame());
    expect(calls).toBe(2);
    unsubscribe();
    game.replace(newGameFor(PACKS.triumph, nanoid));
    expect(calls).toBe(2);
  });

  it("[pack.units] a choice made in a Triumph! game is saved and kept, but MU stays shown", () => {
    const game = createAppStore(newGameFor(PACKS.triumph, nanoid));
    const { get, writes } = storage('"in"');
    const units = createUnitsStore(game, get);

    units.setUnits("cm");

    expect([units.getState().units, units.getState().choice]).toEqual(["mu", "cm"]);
    expect(writes).toEqual(['"cm"']);
  });
});
