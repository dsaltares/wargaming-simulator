import { type Player, playersOf } from "@wargaming/core/model/players.ts";
import { newGameFor } from "@wargaming/core/new-game.ts";
import type { Dice } from "@wargaming/core/triumph/setup.ts";
import { describe, expect, it } from "vitest";
import { armyFields, chosenArmy } from "#/logic/triumph/army-fields.ts";
import { withSideFactions } from "#/logic/triumph/battle-edges.ts";
import { canGoNext, canRoll, startWizard, wizardReducer } from "#/logic/triumph/terrain-wizard.ts";
import {
  battlefieldOptions,
  invaded,
  type WizardAction,
  type WizardState,
  wizardFactions,
} from "#/logic/triumph/terrain-wizard-state.ts";
import { contestLines } from "#/logic/triumph/terrain-wizard-text.ts";
import { createAppStore } from "#/shell/app-store.ts";
import { saveFactions } from "#/shell/triumph/save-factions.ts";

const NAMES = { a: "Player 1", b: "Player 2" };

function play(state: WizardState, ...actions: WizardAction[]): WizardState {
  return actions.reduce(wizardReducer, state);
}

const roll = (a: number, b: number): WizardAction => ({ type: "roll", dice: [a, b] as Dice });
const dryNear: WizardAction = {
  type: "army",
  side: "b",
  army: { invasion: 0, maneuver: 0, topographies: ["dry"] },
};

describe("the factions on the step Topography", () => {
  it("[tgen.faction#several] 73c shows Maneuver 2 and Home Arable, and asks which of its two invasion ratings", () => {
    expect(armyFields("73c")).toEqual({
      invasion: {
        type: "choice",
        entries: [
          { value: 4, text: "4 (Under Alexander 335-328 BC)" },
          { value: 2, text: "2 (In Macedonia under Antipater 334-319 BC)" },
        ],
      },
      maneuver: { type: "fixed", entry: { value: 2, text: "2" } },
      home: { type: "fixed", entry: { value: ["arable"], text: "Arable" } },
    });
  });

  it("[tgen.faction#several] the invasion rating starts at Choose…, and Roll waits until it is chosen", () => {
    let state = play(startWizard(NAMES, { a: "73c" }), dryNear);
    expect(state.armies.a).toEqual({
      type: "faction",
      faction: "73c",
      chosen: { invasion: null, maneuver: 0, home: 0 },
    });
    expect(canRoll(state)).toBe(false);

    state = play(state, { type: "entry", side: "a", field: "invasion", index: 0 });
    expect(canRoll(state)).toBe(true);
    expect(chosenArmy(state.armies.a)).toEqual({
      invasion: 4,
      maneuver: 2,
      topographies: ["arable"],
    });
  });

  it("[tgen.faction#several] a fixed field, or an entry the list doesn't have, can't be chosen", () => {
    const state = play(
      startWizard(NAMES, { a: "73c" }),
      { type: "entry", side: "a", field: "maneuver", index: 1 },
      { type: "entry", side: "a", field: "invasion", index: 2 },
    );
    expect(state.armies.a).toEqual(startWizard(NAMES, { a: "73c" }).armies.a);
  });

  it("[tgen.faction#rolls] Antipater's rating 2 and the dice 1 and 4 make 3 and 4, and the battlefield Arable", () => {
    const state = play(
      startWizard(NAMES, { a: "73c" }),
      { type: "entry", side: "a", field: "invasion", index: 1 },
      dryNear,
      roll(1, 4),
    );
    const contest = state.topography.rolls.at(-1);
    expect(contest?.scores).toEqual({ a: 3, b: 4 });
    expect(contest && contestLines(contest, NAMES)).toEqual([
      "Player 1 rolled 1, for a score of 3.",
      "Player 2 rolled 4, for a score of 4.",
    ]);
    expect(canGoNext(state)).toBe(true);
    expect(state.topography.battlefield).toBe("arable");
  });

  it("[tgen.faction#homes] 44b's home Dry or Delta, invaded, asks for the battlefield from Dry and Delta", () => {
    expect(armyFields("44b").home).toEqual({
      type: "choice",
      entries: [
        { value: ["dry", "delta"], text: "Dry or Delta (728-662 BC)" },
        { value: ["dry"], text: "Dry (745-729 and 661-593 BC)" },
      ],
    });
    const state = play(
      startWizard(NAMES, { a: "44b" }),
      { type: "entry", side: "a", field: "home", index: 0 },
      dryNear,
      roll(1, 6),
    );
    expect(invaded(state)).toBe("a");
    expect(battlefieldOptions(state)).toEqual(["dry", "delta"]);
    expect(state.topography.battlefield).toBeNull();
  });

  it("[tgen.faction#change] Early Sumerian gives 2, 2 and Delta, and No faction gives back 0, 0 and no topography", () => {
    let state = play(startWizard(NAMES), {
      type: "army",
      side: "a",
      army: { invasion: 3, maneuver: 0, topographies: [] },
    });

    state = play(state, { type: "faction", side: "a", faction: "1a" });
    expect(chosenArmy(state.armies.a)).toEqual({
      invasion: 2,
      maneuver: 2,
      topographies: ["delta"],
    });

    state = play(state, { type: "faction", side: "a", faction: undefined });
    expect(state.armies.a).toEqual({
      type: "typed",
      army: { invasion: 0, maneuver: 0, topographies: [] },
    });
  });

  it("[tgen.faction#change] another faction starts its fields anew", () => {
    const state = play(
      startWizard(NAMES, { a: "73c" }),
      { type: "entry", side: "a", field: "invasion", index: 0 },
      { type: "faction", side: "a", faction: "44b" },
      { type: "faction", side: "a", faction: "73c" },
    );
    expect(state.armies.a).toEqual(startWizard(NAMES, { a: "73c" }).armies.a);
  });

  it("[tgen.faction#change] after the first roll the faction is fixed", () => {
    const state = play(startWizard(NAMES, { a: "1a" }), dryNear, roll(3, 3), {
      type: "faction",
      side: "a",
      faction: "73c",
    });
    expect(wizardFactions(state)).toEqual({ a: "1a" });
  });
});

describe("saving the factions", () => {
  const players: Player[] = [
    { seat: 1, name: "Ann", colour: "green", faction: "73c" },
    { seat: 2, name: "Bob", colour: "blue" },
    { seat: 3, name: "Cy", colour: "red", faction: "44b" },
  ];

  it("[tgen.save-factions#roll] the players with the sides' factions, all else unchanged", () => {
    expect(withSideFactions(players, { b: "1a" })).toEqual([
      { seat: 1, name: "Ann", colour: "green" },
      { seat: 2, name: "Bob", colour: "blue", faction: "1a" },
      { seat: 3, name: "Cy", colour: "red", faction: "44b" },
    ]);
    expect(withSideFactions(players, { b: "1a" })?.[0]).not.toHaveProperty("faction");
  });

  it("[tgen.save-factions#roll] nothing when no faction changed", () => {
    expect(withSideFactions(players, { a: "73c" })).toBeNull();
  });

  it("[tgen.save-factions#roll] applies one players.set with the factions chosen, and nothing when they are as they were", () => {
    let next = 0;
    const newId = () => `id${String(next++).padStart(19, "0")}`;
    const store = createAppStore(newGameFor("triumph", newId));

    saveFactions(store, playersOf(store.getState()), { a: "1a" });
    saveFactions(store, playersOf(store.getState()), { a: "1a" });

    expect(store.getHistory().commands.map(({ type }) => type)).toEqual(["players.set"]);
    expect(playersOf(store.getState())[0]?.faction).toBe("1a");
    expect(playersOf(store.getState())[1]).not.toHaveProperty("faction");
  });
});
