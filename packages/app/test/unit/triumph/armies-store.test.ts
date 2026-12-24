import { createGameStore } from "@wargaming/core/game-store.ts";
import { describe, expect, it } from "vitest";
import { armyParts, rowKey } from "#/logic/triumph/army-panel.ts";
import { createArmiesStore, followGame } from "#/renderer/triumph/armies-store.ts";
import { importSample, newTriumphGame } from "#test/fixtures/triumph-sample.ts";

function setUp() {
  const store = createGameStore(newTriumphGame());
  store.dispatch(importSample());
  const armies = createArmiesStore();
  followGame(armies, store);
  const part = armyParts(store.getState())[0];
  const rows = part?.kind === "army" ? (part.sections[0]?.rows ?? []) : [];
  const row = (name: string) => {
    const found = rows.find((each) => each.name === name);
    if (found === undefined) {
      throw new Error(`no row ${name}`);
    }
    return found;
  };
  return { store, armies, row };
}

describe('the numbers chosen in the "Armies" panel', () => {
  it("[army.choose#count] a number is cut to what its row has, and goes with its row", () => {
    const { store, armies, row } = setUp();
    const knights = row("Knights");
    armies.choose(rowKey(knights), 3);
    armies.choose(rowKey(row("Horde")), 1);

    const last = knights.standIds.at(-1) ?? "";
    expect(store.dispatch({ type: "army.discard", args: { standIds: [last] } }).ok).toBe(true);
    expect(armies.getState().chosen).toEqual({ [rowKey(knights)]: 2, [rowKey(row("Horde"))]: 1 });

    store.undo();
    store.undo();
    store.redo();
    expect(armies.getState().chosen).toEqual({});
  });

  it("[army.choose#count] unchoose clears only the rows given, and 0 leaves no number", () => {
    const { armies, row } = setUp();
    armies.choose(rowKey(row("Knights")), 2);
    armies.choose(rowKey(row("Horde")), 2);
    armies.choose(rowKey(row("Horde")), 0);
    expect(armies.getState().chosen).toEqual({ [rowKey(row("Knights"))]: 2 });

    armies.choose(rowKey(row("Rabble")), 1);
    armies.unchoose([rowKey(row("Knights"))]);
    expect(armies.getState().chosen).toEqual({ [rowKey(row("Rabble"))]: 1 });
  });
});
