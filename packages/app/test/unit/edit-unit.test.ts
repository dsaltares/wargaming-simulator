import type { Command } from "@wargaming/core/commands/command.ts";
import { createGameStore, type GameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import {
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  formationFilesDefaults,
  formationFormDefaults,
  laysOutSkirmish,
  MIXED_BASES_MESSAGE,
  NAME_ERROR,
  readFormationForm,
  readRenameForm,
  unitFormationArgs,
  withFormation,
} from "#/logic/unit-form.ts";
import { ungroupNames } from "#/logic/unit-names.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { standsOf, ungroupUnit } from "#/shell/edit-unit.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_32: Base = { shape: "round", diameter: 32 };
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const SPEARMEN = "SpearmenXXXXXXXXXXXXX";

function recordingStore(store: GameStore, commands: Command[]): GameStore {
  return {
    ...store,
    dispatch(command) {
      commands.push(command);
      return store.dispatch(command);
    },
  };
}

/** The unit of `state.ungroup#regiment`: "Spearmen", 2 files of `A` at (0, 0) and `B` at (25, 0). */
function spearmen() {
  return tableWithUnits({
    unit: unitOf(SPEARMEN, [A, B], { type: "close-order", files: 2 }, "Spearmen"),
    stands: [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 25)],
  });
}

describe("ungroupNames", () => {
  it('[unit.ungroup-action#names] names the stands "Spearmen 1" and "Spearmen 2"', () => {
    expect(ungroupNames("Spearmen", 2)).toEqual(["Spearmen 1", "Spearmen 2"]);
  });

  it("cuts a long name to fit 40 characters with the suffix, then trims it", () => {
    const name = `${"a".repeat(37)} bc`;
    const names = ungroupNames(name, 10);
    expect(names[0]).toBe(`${"a".repeat(37)} 1`);
    expect(names[9]).toBe(`${"a".repeat(37)} 10`);
    expect(names.every((each) => each.length <= 40)).toBe(true);
  });
});

describe("ungrouping the selected unit", () => {
  it("[unit.ungroup-action#names] applies one unit.ungroup and selects the new units", () => {
    const commands: Command[] = [];
    const store = recordingStore(createGameStore(spearmen()), commands);
    const selection = createSelectionStore({ kind: "units", ids: [SPEARMEN] });
    const ids = ["new-1-000000000000000", "new-2-000000000000000"];
    const unit = store.getState().units[0];
    if (unit === undefined) {
      throw new Error("No unit");
    }

    const result = ungroupUnit({ store, selection }, unit, () => ids.shift() ?? "");

    expect(result.ok).toBe(true);
    expect(commands).toEqual([
      {
        type: "unit.ungroup",
        args: {
          unitId: SPEARMEN,
          units: [
            { id: "new-1-000000000000000", name: "Spearmen 1" },
            { id: "new-2-000000000000000", name: "Spearmen 2" },
          ],
        },
      },
    ]);
    expect(selection.getSelection()).toEqual({
      kind: "units",
      ids: ["new-1-000000000000000", "new-2-000000000000000"],
    });
  });
});

describe("rename form", () => {
  it("[unit.rename-dialog#rename] trims the name", () => {
    expect(readRenameForm("  Skinks ")).toEqual({ errors: {}, name: "Skinks" });
  });

  it("rejects a blank or over-long name", () => {
    expect(readRenameForm("   ")).toEqual({ errors: { name: NAME_ERROR }, name: null });
    expect(readRenameForm("a".repeat(41)).name).toBeNull();
  });
});

describe("formation form", () => {
  it("[unit.formation-dialog#skirmish] a close-order regiment switched to skirmish staggers in its 3 files", () => {
    const state = regimentOfSeven();
    const unit = state.units[0];
    if (unit === undefined) {
      throw new Error("No unit");
    }
    const stands = state.stands;
    const fields = formationFormDefaults(unit, stands, "in");
    const skirmish = withFormation(fields, "skirmish", formationFilesDefaults(unit, stands));

    expect(laysOutSkirmish(unit)).toBe(true);
    expect(skirmish).toEqual({ formation: "skirmish", files: "3", chain: "1", spread: "9" });
    expect(readFormationForm(skirmish, stands, "in", true)).toEqual({
      errors: {},
      formation: { type: "skirmish", chain: 25, spread: 229 },
      stagger: 3,
    });
    expect(
      unitFormationArgs(REGIMENT_UNIT_ID, { type: "skirmish", chain: 25, spread: 229 }, 3),
    ).toEqual({
      unitId: REGIMENT_UNIT_ID,
      formation: { type: "skirmish", chain: 25, spread: 229 },
      stagger: 3,
    });
  });

  it("limits a close-order unit's skirmish Files from 1 to its stand count", () => {
    const { stands } = regimentOfSeven();
    const fields = { formation: "skirmish", files: "8", chain: "1", spread: "9" } as const;
    expect(readFormationForm(fields, stands, "in", true)).toEqual({
      errors: { files: "Enter a whole number from 1 to 7." },
      formation: null,
    });
  });

  it("[unit.formation-dialog#skirmish-stays] a skirmish unit's new spread sends no stagger", () => {
    const unit = unitOf(SPEARMEN, [A, B], { type: "skirmish", chain: 25, spread: 229 });
    const stands = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 100)];
    const fields = { ...formationFormDefaults(unit, stands, "in"), spread: "10" };

    expect(laysOutSkirmish(unit)).toBe(false);
    expect(readFormationForm(fields, stands, "in", false)).toEqual({
      errors: {},
      formation: { type: "skirmish", chain: 25, spread: 254 },
    });
    expect(
      unitFormationArgs(SPEARMEN, { type: "skirmish", chain: 25, spread: 254 }),
    ).not.toHaveProperty("stagger");
  });

  it("starts a skirmish unit from its chain and spread in the chosen units", () => {
    const unit = unitOf(SPEARMEN, [A, B], { type: "skirmish", chain: 51, spread: 152 });
    const stands = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 100)];
    expect(formationFormDefaults(unit, stands, "in")).toEqual({
      formation: "skirmish",
      files: "2",
      chain: "2",
      spread: "6",
    });
    expect(formationFormDefaults(unit, stands, "cm")).toMatchObject({
      chain: "5.1",
      spread: "15.2",
    });
  });

  it("allows Files from 1 to the number of stands", () => {
    const state = regimentOfSeven();
    const fields = { formation: "close-order", files: "8", chain: "1", spread: "9" } as const;
    expect(readFormationForm(fields, state.stands, "in")).toEqual({
      errors: { files: "Enter a whole number from 1 to 7." },
      formation: null,
    });
  });

  it("[unit.files-range#monster] limits Files around a monster from 2 to 4", () => {
    const stands = [
      standAt(A, { shape: "rect", width: 20, depth: 20 }, 0),
      standAt(B, { shape: "rect", width: 20, depth: 20 }, 100),
      standAt("stand-M-0000000000000", { shape: "rect", width: 40, depth: 40 }, 200),
    ];
    const fields = { formation: "close-order", files: "5", chain: "1", spread: "9" } as const;
    expect(readFormationForm(fields, stands, "in")).toEqual({
      errors: { files: "Enter a whole number from 2 to 4." },
      formation: null,
    });
    expect(readFormationForm({ ...fields, files: "2" }, stands, "in").formation).toEqual({
      type: "close-order",
      files: 2,
    });
  });

  it("mixed bases can't take close order", () => {
    const stands = [standAt(A, SQUARE_25, 0), standAt(B, ROUND_32, 100)];
    const fields = { formation: "close-order", files: "2", chain: "1", spread: "9" } as const;
    expect(readFormationForm(fields, stands, "in")).toEqual({
      errors: { formation: MIXED_BASES_MESSAGE },
      formation: null,
    });
  });

  it("reads a unit's stands in its order", () => {
    const store = createGameStore(tableWith(standAt(A, SQUARE_25, 0)));
    const unit = store.getState().units[0];
    expect(unit && standsOf(store, unit).map(({ id }) => id)).toEqual([A]);
  });
});
