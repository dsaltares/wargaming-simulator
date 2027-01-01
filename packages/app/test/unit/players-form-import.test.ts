import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import {
  importCommands,
  initialForm,
  type PlayersForm,
  type PlayersFormEvent,
  playersCommand,
  reduceForm,
  rowListName,
} from "#/logic/players-form.ts";
import { type BuilderList, readBuilderList } from "#/logic/triumph/builder-list.ts";
import { annAndBo } from "#test/fixtures/triumph-armies.ts";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

function counter(prefix = "id") {
  let next = 0;
  return () => `${prefix}${String(next++).padStart(21 - prefix.length, "0")}`;
}

function sample(): BuilderList {
  const result = readBuilderList(SAMPLE);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.list;
}

const GAME = newGameFor(PACKS.triumph, counter());
const IMPORT: PlayersFormEvent = { type: "import", seat: 1, list: sample() };

function formAfter(...events: PlayersFormEvent[]): PlayersForm {
  return events.reduce(reduceForm, initialForm(GAME, PACKS.triumph));
}

describe('importing in the "Players" form', () => {
  it("[army.players-dialog#save] the import sets the row's faction and name, then one players.set and one army.import", () => {
    const form = formAfter(IMPORT);

    expect(form.rows[0]?.faction).toBe("1b");
    expect(form.rows.map((row) => rowListName(row, GAME))).toEqual(["Kish at dawn", undefined]);
    expect(playersCommand(form, GAME)).toEqual({
      players: [
        { seat: 1, name: "Player 1", colour: "red", faction: "1b" },
        { seat: 2, name: "Player 2", colour: "blue" },
      ],
    });
    const commands = importCommands(form, counter("n"));
    expect(commands.map(({ type, args }) => [type, args.seat, args.stands.length])).toEqual([
      ["army.import", 1, 12],
    ]);
  });

  it("[army.players-dialog#save] the list of the faction the row already has applies only the army.import", () => {
    const game = {
      ...GAME,
      players: [
        { seat: 1, name: "Player 1", colour: "red" as const, faction: "1b" },
        { seat: 2, name: "Player 2", colour: "blue" as const },
      ],
    };
    const form = reduceForm(initialForm(game, PACKS.triumph), IMPORT);

    expect(playersCommand(form, game)).toBeNull();
    expect(importCommands(form, counter("n"))).toHaveLength(1);
  });

  it("[army.players-dialog#save] imports for both rows come in the rows' order, and a later import replaces an earlier", () => {
    const other = { ...sample(), name: "Second" };
    const form = formAfter(
      { type: "import", seat: 2, list: sample() },
      { ...IMPORT, list: other },
      IMPORT,
    );

    expect(
      importCommands(form, counter("n")).map(({ args }) => [args.seat, args.list.name]),
    ).toEqual([
      [1, "Kish at dawn"],
      [2, "Kish at dawn"],
    ]);
  });

  it("[army.players-dialog#forget] another faction forgets the import, and so does No faction", () => {
    const early = formAfter(IMPORT, { type: "faction", seat: 1, faction: "1a" });
    const none = formAfter(IMPORT, { type: "faction", seat: 1, faction: undefined });

    expect(playersCommand(early, GAME)?.players[0]).toEqual({
      seat: 1,
      name: "Player 1",
      colour: "red",
      faction: "1a",
    });
    expect(early.rows.map((row) => rowListName(row, GAME))).toEqual([undefined, undefined]);
    expect(importCommands(early, counter("n"))).toEqual([]);
    expect(importCommands(none, counter("n"))).toEqual([]);
  });

  it("[army.players-dialog#forget] names and colours keep the import", () => {
    const form = formAfter(
      IMPORT,
      { type: "name", seat: 1, text: "Ann" },
      { type: "colour", seat: 1, colour: "green" },
    );

    expect(importCommands(form, counter("n"))).toHaveLength(1);
  });

  it("[army.players-dialog#save] a row whose player has a list shows its name", () => {
    const game = annAndBo();
    const form = initialForm(game, PACKS.triumph);

    expect(form.rows.map((row) => rowListName(row, game))).toEqual(["Ur", undefined]);
  });
});
