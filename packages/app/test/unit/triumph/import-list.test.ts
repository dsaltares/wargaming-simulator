import { applyCommand } from "@wargaming/core/apply-command.ts";
import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { type GameState, GameStateSchema } from "@wargaming/core/model/game-state.ts";
import { okState } from "@wargaming/core/test/fixtures.ts";
import { armyOf } from "@wargaming/core/triumph/army.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import {
  armyImportCommand,
  type ImportListView,
  importListView,
  replacesText,
} from "#/logic/triumph/import-list.ts";
import { annAndBo, annWithLosses } from "#test/fixtures/triumph-armies.ts";
import FANTASY from "#test/fixtures/triumph-army-builder/fantasy-list.en.json.txt?raw";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

function sampleWith(pattern: RegExp | string, replacement: string): string {
  const text = SAMPLE.replace(pattern, replacement);
  expect(text).not.toBe(SAMPLE);
  return text;
}

function shown(view: ImportListView): readonly string[] {
  switch (view.kind) {
    case "empty":
      return [];
    case "error":
      return [view.message];
    case "list":
      return [view.summary, view.factionLabel, ...view.unmatched];
  }
}

const UNMATCHED = () => sampleWith(/("code": "SS",[\s\S]*?"stands": )3/, "$12");

describe("the Import list dialog's view", () => {
  it('[army.import-dialog#valid] the sample list reads "Kish at dawn: 12 stands, 42.5 points" and its faction', () => {
    const view = importListView(SAMPLE);

    expect(view.kind).toBe("list");
    expect(shown(view)).toEqual([
      "Kish at dawn: 12 stands, 42.5 points",
      "Gilgamesh Era Sumerian (2799–2334 BC)",
    ]);
  });

  it("[army.import-dialog#unmatched] a Shower Shooting card for 2 stands isn't counted", () => {
    const view = importListView(UNMATCHED());

    expect(view.kind).toBe("list");
    expect(shown(view)).toEqual([
      "Kish at dawn: 12 stands, 39.5 points",
      "Gilgamesh Era Sumerian (2799–2334 BC)",
      `"Shower Shooting" isn't counted in the points: its stands aren't clear.`,
    ]);
  });

  it("[army.import-errors#messages] each text that isn't a valid list shows its one message", () => {
    const texts = [
      "Kish",
      '{"format":"other"}',
      sampleWith('"version": 1', '"version": 2'),
      FANTASY,
      sampleWith('"key": "1b"', '"key": "999z"'),
      SAMPLE.replaceAll('"troopType": "CHT"', '"troopType": "XXX"'),
      sampleWith(/("troopType": "LFT",[\s\S]*?"stands": )1/, "$10"),
      sampleWith(/"contingents": \[[\s\S]*\],(\s*"battleCards")/, '"contingents": [],$1'),
    ];

    expect(texts.map((text) => shown(importListView(text)))).toEqual([
      ["This isn't a list from Triumph! Army Builder."],
      ["This isn't a list from Triumph! Army Builder."],
      ["This list is from a newer Triumph! Army Builder than this app knows."],
      ["Only Triumph! lists can be imported, not Fantasy Triumph!."],
      ['There is no faction for "Fixture Builder Army".'],
      ["This list can't be read."],
      ["This list can't be read."],
      ["This list has no troops."],
    ]);
  });

  it("[army.import-errors#messages] an empty field shows no message", () => {
    expect(importListView("")).toEqual({ kind: "empty" });
    expect(importListView("  \n ")).toEqual({ kind: "empty" });
  });
});

describe("what an import replaces", () => {
  it("[army.import-replaces#warning] counts every stand, camps included, and those on the table", () => {
    const game = annAndBo();

    expect(decodeJson(GameStateSchema, encodeJson(GameStateSchema, game)).ok).toBe(true);
    expect(replacesText(game, 1, "Ann")).toBe(
      "This replaces Ann's army: 15 stands, 4 of them on the table.",
    );
    expect(replacesText(game, 2, "Bo")).toBe(
      "This replaces Bo's army: 1 stand, 1 of them on the table.",
    );
  });

  it("[army.lost-import#fresh] counts lost stands and the lost camp as stands off the table", () => {
    const game = annWithLosses();

    expect(decodeJson(GameStateSchema, encodeJson(GameStateSchema, game)).ok).toBe(true);
    expect(replacesText(game, 1, "Ann")).toBe(
      "This replaces Ann's army: 13 stands, 1 of them on the table.",
    );
  });

  it("[army.lost-import#fresh] importing over losses leaves 12 stands in reserve and no lost camp", () => {
    const view = importListView(SAMPLE);
    if (view.kind !== "list") {
      throw new Error("Expected a list");
    }
    let next = 0;
    const newId = () => `n${String(next++).padStart(20, "0")}`;
    const command = armyImportCommand(1, view.list, newId);

    const army = armyOf(okState(applyCommand(annWithLosses(), command)), 1);

    expect(army?.offTable.map(({ place }) => place)).toEqual(Array(12).fill("reserve"));
    expect(army?.lostCamps).toBeUndefined();
  });

  it("[army.lost-import#fresh] warns a player who has only a lost camp", () => {
    const game: GameState = {
      ...annWithLosses(),
      stands: [],
      units: [],
      armies: [{ seat: 2, offTable: [], lostCamps: [{ id: "K".repeat(21), camp: "camp" }] }],
    };

    expect(replacesText(game, 2, "Bo")).toBe(
      "This replaces Bo's army: 1 stand, 0 of them on the table.",
    );
  });

  it("says nothing for a player without stands", () => {
    const game = { ...newGameFor(PACKS.triumph, () => "x".repeat(21)), stands: [], units: [] };

    expect(replacesText(game, 1, "Player 1")).toBeNull();
  });
});

describe("the army.import of a list", () => {
  it("[army.players-dialog#save] gives every stand a new ID, in the list's order", () => {
    const view = importListView(SAMPLE);
    if (view.kind !== "list") {
      throw new Error("Expected a list");
    }
    let next = 0;
    const command = armyImportCommand(2, view.list, () => `n${String(next++).padStart(20, "0")}`);

    expect(command.type).toBe("army.import");
    expect(command.args.seat).toBe(2);
    expect(command.args.list).toEqual({ name: "Kish at dawn", cards: ["DD", "FC", "SF", "SS"] });
    expect(command.args.stands.map(({ troop }) => troop)).toEqual(view.list.troops);
    expect(new Set(command.args.stands.map(({ id }) => id)).size).toBe(12);
  });
});
