import type { GameState } from "@wargaming/core/model/game-state.ts";
import { DEFAULT_PLAYERS } from "@wargaming/core/model/players.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import {
  canAdd,
  canRemove,
  canSave,
  changesCount,
  initialForm,
  NAME_LENGTH_ERROR,
  NAME_TAKEN_ERROR,
  nameErrors,
  type PlayersForm,
  type PlayersFormEvent,
  playersCommand,
  reduceForm,
  unitCounts,
  unitCountText,
} from "#/logic/players-form.ts";

function counter() {
  let next = 0;
  return () => `id${String(next++).padStart(19, "0")}`;
}

const NEW_GAME = createNewGame({ newId: counter() });
const NO_UNITS: GameState = { ...NEW_GAME, stands: [], units: [] };

function reduceAll(form: PlayersForm, ...events: PlayersFormEvent[]): PlayersForm {
  return events.reduce(reduceForm, form);
}

const looks = (form: PlayersForm) =>
  form.rows.map(({ seat, name, colour }) => [seat, name, colour]);

describe("players form", () => {
  it("[player.dialog#generic] opens on a new Generic game with Player 1 red with 1 unit and Player 2 blue with none", () => {
    const form = initialForm(NEW_GAME, PACKS.generic);
    const counts = unitCounts(NEW_GAME);

    expect(looks(form)).toEqual([
      [1, "Player 1", "red"],
      [2, "Player 2", "blue"],
    ]);
    expect(form.rows.map(({ seat }) => unitCountText(counts.get(seat) ?? 0))).toEqual([
      "1 unit",
      "No units",
    ]);
    expect(changesCount(form)).toBe(true);
    expect(changesCount(initialForm(NEW_GAME, PACKS.triumph))).toBe(false);
  });

  it("[player.dialog#generic] counts units as No units, 1 unit or n units", () => {
    expect([0, 1, 2, 12].map(unitCountText)).toEqual(["No units", "1 unit", "2 units", "12 units"]);
  });

  it("[player.dialog-add#third] adds a third row reading Player 3, Green", () => {
    const form = reduceForm(initialForm(NEW_GAME, PACKS.generic), { type: "add" });

    expect(looks(form)[2]).toEqual([3, "Player 3", "green"]);
  });

  it("[player.dialog-add#refill] uses the freed seat, name and colour again, after the kept row", () => {
    const form = reduceAll(
      initialForm(NO_UNITS, PACKS.generic),
      { type: "remove", seat: 1 },
      { type: "add" },
    );

    expect(playersCommand(form, NO_UNITS)).toEqual({
      players: [
        { seat: 2, name: "Player 2", colour: "blue" },
        { seat: 1, name: "Player 1", colour: "red" },
      ],
    });
  });

  it("[player.dialog-add#refill] names a new row from its seat up, skipping a trimmed name a row has", () => {
    const form = reduceAll(
      initialForm(NO_UNITS, PACKS.generic),
      { type: "name", seat: 1, text: " Player 3 " },
      { type: "add" },
    );

    expect(looks(form)[2]).toEqual([3, "Player 4", "green"]);
  });

  it("[player.dialog-add#limits] disables Remove for a player with units, and at the fewest and most players", () => {
    const counts = unitCounts(NEW_GAME);
    let form = initialForm(NEW_GAME, PACKS.generic);
    expect(canRemove(form, counts.get(1) ?? 0)).toBe(false);
    expect(canRemove(form, counts.get(2) ?? 0)).toBe(true);

    form = reduceForm(form, { type: "remove", seat: 2 });
    expect(canRemove(form, 0)).toBe(false);

    for (let added = 0; added < 7; added++) {
      expect(canAdd(form)).toBe(true);
      form = reduceForm(form, { type: "add" });
    }
    expect(form.rows).toHaveLength(8);
    expect(canAdd(form)).toBe(false);
    expect(reduceForm(form, { type: "add" })).toBe(form);
  });

  it("[player.dialog-add#limits] keeps Triumph!'s two players, with neither Remove nor Add enabled", () => {
    const form = initialForm(NO_UNITS, PACKS.triumph);

    expect(canAdd(form)).toBe(false);
    expect(canRemove(form, 0)).toBe(false);
  });

  it("[player.dialog-add#limits] opens a game with more players than the pack allows", () => {
    const players = [...DEFAULT_PLAYERS, { seat: 3, name: "Cy", colour: "green" as const }];
    const game = { ...NO_UNITS, game: "triumph" as const, players };
    const form = initialForm(game, PACKS.triumph);

    expect(form.rows).toHaveLength(3);
    expect(canAdd(form)).toBe(false);
    expect(playersCommand(reduceForm(form, { type: "name", seat: 3, text: "Di" }), game)).toEqual({
      players: [...DEFAULT_PLAYERS, { seat: 3, name: "Di", colour: "green" }],
    });
  });

  it("[player.dialog-colour#swap] gives Player 1 Blue and Player 2 Red", () => {
    const form = reduceForm(initialForm(NEW_GAME, PACKS.generic), {
      type: "colour",
      seat: 1,
      colour: "blue",
    });

    expect(looks(form)).toEqual([
      [1, "Player 1", "blue"],
      [2, "Player 2", "red"],
    ]);
  });

  it("[player.dialog-colour#swap] gives a free colour without touching other rows", () => {
    const form = reduceForm(initialForm(NEW_GAME, PACKS.generic), {
      type: "colour",
      seat: 2,
      colour: "grey",
    });

    expect(looks(form)).toEqual([
      [1, "Player 1", "red"],
      [2, "Player 2", "grey"],
    ]);
  });

  it("[player.dialog-names#invalid] shows a blank, then a repeated name on the second row, then nothing", () => {
    const form = initialForm(NEW_GAME, PACKS.generic);
    const second = (text: string) => reduceForm(form, { type: "name", seat: 2, text });

    expect(nameErrors(second("  "))).toEqual([undefined, NAME_LENGTH_ERROR]);
    expect(canSave(second("  "))).toBe(false);
    expect(nameErrors(second("Player 1 "))).toEqual([undefined, NAME_TAKEN_ERROR]);
    expect(canSave(second("Player 1 "))).toBe(false);
    expect(nameErrors(second("Ann"))).toEqual([undefined, undefined]);
    expect(canSave(second("Ann"))).toBe(true);
  });

  it("[player.dialog-names#invalid] refuses a name over 40 characters and allows 40", () => {
    const form = initialForm(NEW_GAME, PACKS.generic);
    const second = (text: string) => reduceForm(form, { type: "name", seat: 2, text });

    expect(nameErrors(second("x".repeat(41)))[1]).toBe(NAME_LENGTH_ERROR);
    expect(nameErrors(second(` ${"x".repeat(40)} `))[1]).toBeUndefined();
  });

  it("[player.dialog-names#invalid] shows a repeat on the later of the two rows", () => {
    const form = reduceForm(initialForm(NEW_GAME, PACKS.generic), {
      type: "name",
      seat: 1,
      text: "Player 2",
    });

    expect(nameErrors(form)).toEqual([undefined, NAME_TAKEN_ERROR]);
  });

  it("[player.dialog-save#save] saves trimmed names and the new row", () => {
    const form = reduceAll(
      initialForm(NEW_GAME, PACKS.generic),
      { type: "name", seat: 1, text: " Ann " },
      { type: "add" },
    );

    expect(playersCommand(form, NEW_GAME)).toEqual({
      players: [
        { seat: 1, name: "Ann", colour: "red" },
        { seat: 2, name: "Player 2", colour: "blue" },
        { seat: 3, name: "Player 3", colour: "green" },
      ],
    });
  });

  it("[player.dialog-save#save] keeps a stored faction", () => {
    const players = [
      { seat: 1, name: "Ann", colour: "red" as const, faction: "abc" },
      { seat: 2, name: "Bo", colour: "blue" as const },
    ];
    const game = { ...NO_UNITS, game: "triumph" as const, players };
    const form = reduceForm(initialForm(game, PACKS.triumph), {
      type: "colour",
      seat: 2,
      colour: "green",
    });

    expect(playersCommand(form, game)?.players[0]).toEqual(players[0]);
  });

  it("[faction.field#choose] sets the first row's faction and saves it, the second row without one", () => {
    const game = newGameFor(PACKS.triumph, counter());
    const form = reduceForm(initialForm(game, PACKS.triumph), {
      type: "faction",
      seat: 1,
      faction: "73c",
    });

    expect(playersCommand(form, game)).toEqual({
      players: [
        { seat: 1, name: "Player 1", colour: "red", faction: "73c" },
        { seat: 2, name: "Player 2", colour: "blue" },
      ],
    });
  });

  it("[faction.field#none] No faction removes the field, so the default players are saved", () => {
    const players = [
      { seat: 1, name: "Player 1", colour: "red" as const, faction: "73c" },
      { seat: 2, name: "Player 2", colour: "blue" as const },
    ];
    const game = { ...NO_UNITS, game: "triumph" as const, players };
    const form = reduceForm(initialForm(game, PACKS.triumph), {
      type: "faction",
      seat: 1,
      faction: undefined,
    });

    expect(form.rows[0]).not.toHaveProperty("faction");
    expect(playersCommand(form, game)).toEqual({ players: DEFAULT_PLAYERS });
  });

  it("[player.dialog-save#nothing] chooses no command when nothing changed", () => {
    const form = initialForm(NEW_GAME, PACKS.generic);

    expect(playersCommand(form, NEW_GAME)).toBeNull();
    expect(
      playersCommand(reduceForm(form, { type: "name", seat: 1, text: " Player 1 " }), NEW_GAME),
    ).toBeNull();
  });

  it("[player.dialog-save#nothing] chooses no command while a name shows a message", () => {
    const form = reduceForm(initialForm(NEW_GAME, PACKS.generic), {
      type: "name",
      seat: 1,
      text: "",
    });

    expect(playersCommand(form, NEW_GAME)).toBeNull();
  });
});
