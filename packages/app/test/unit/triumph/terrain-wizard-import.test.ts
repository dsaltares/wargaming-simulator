import { describe, expect, it } from "vitest";
import { chosenArmy } from "#/logic/triumph/army-fields.ts";
import { type BuilderList, readBuilderList } from "#/logic/triumph/builder-list.ts";
import {
  sideListName,
  startWizard,
  wizardImportCommands,
  wizardReducer,
} from "#/logic/triumph/terrain-wizard.ts";
import {
  type WizardAction,
  type WizardState,
  wizardFactions,
} from "#/logic/triumph/terrain-wizard-state.ts";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

const NAMES = { a: "Player 1", b: "Player 2" };
const SEATS = { a: 1, b: 2 } as const;

function counter(prefix: string) {
  let next = 0;
  return () => `${prefix}${String(next++).padStart(21 - prefix.length, "0")}`;
}

function sample(name = "Kish at dawn"): BuilderList {
  const result = readBuilderList(SAMPLE);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return { ...result.list, name };
}

function play(...actions: WizardAction[]): WizardState {
  return actions.reduce(wizardReducer, startWizard(NAMES));
}

const DRY: WizardAction = {
  type: "army",
  side: "b",
  army: { invasion: 0, maneuver: 0, topographies: ["dry"] },
};

describe('importing in the "Set up battle" wizard', () => {
  it("[army.wizard#roll] the import fills in 1b's fields and is applied for seat 1 only", () => {
    const state = play({ type: "import", side: "a", list: sample() }, DRY);

    expect(chosenArmy(state.armies.a)).toEqual({
      invasion: 2,
      maneuver: 2,
      topographies: ["delta"],
    });
    expect(wizardFactions(state)).toEqual({ a: "1b" });
    expect(sideListName(state, "a")).toBe("Kish at dawn");
    expect(sideListName(state, "b")).toBeUndefined();
    const commands = wizardImportCommands(state, SEATS, counter("n"));
    expect(commands.map(({ type, args }) => [type, args.seat, args.stands.length])).toEqual([
      ["army.import", 1, 12],
    ]);
  });

  it("[army.wizard#roll] both imports are applied, the far player's first", () => {
    const state = play(
      { type: "import", side: "b", list: sample("Near") },
      { type: "import", side: "a", list: sample("Far") },
    );

    const commands = wizardImportCommands(state, { a: 2, b: 1 }, counter("n"));
    expect(commands.map(({ args }) => [args.seat, args.list.name])).toEqual([
      [2, "Far"],
      [1, "Near"],
    ]);
  });

  it("[army.wizard#roll] another faction forgets the import, the same one or an entry keeps it, and a second import replaces it", () => {
    const imported = play({ type: "import", side: "a", list: sample() });

    expect(wizardReducer(imported, { type: "faction", side: "a", faction: "1b" }).imports).toEqual(
      imported.imports,
    );
    const other = wizardReducer(imported, { type: "faction", side: "a", faction: "1a" });
    expect(other.imports).toEqual({});
    expect(wizardImportCommands(other, SEATS, counter("n"))).toEqual([]);
    expect(
      wizardReducer(imported, { type: "faction", side: "a", faction: undefined }).imports,
    ).toEqual({});
    expect(wizardReducer(imported, { type: "faction", side: "b", faction: "1a" }).imports).toEqual(
      imported.imports,
    );
    const again = wizardReducer(imported, { type: "import", side: "a", list: sample("Ur") });
    expect(sideListName(again, "a", "Lagash")).toBe("Ur");
  });

  it("[army.wizard#roll] after the first roll an import changes nothing", () => {
    const rolled = play({ type: "import", side: "a", list: sample() }, DRY, {
      type: "roll",
      dice: [1, 1],
    });

    const after = wizardReducer(rolled, { type: "import", side: "b", list: sample("Ur") });
    expect(after).toBe(rolled);
  });

  it("[army.wizard#cancel] a player without an import shows their own list's name, and nothing is imported", () => {
    const state = startWizard(NAMES, { a: "1b" });

    expect(sideListName(state, "a", "Lagash")).toBe("Lagash");
    expect(wizardImportCommands(state, SEATS, counter("n"))).toEqual([]);
  });
});
