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
import { MIXED_BASES_MESSAGE, NAME_ERROR, withFormation } from "#/logic/formation-form.ts";
import { readRenameForm } from "#/logic/group-form.ts";
import {
  faceLocked,
  readReformForm,
  redressShown,
  reformFilesDefaults,
  reformFormDefaults,
  reformStaggers,
  unitReformArgs,
  withReformChanges,
} from "#/logic/reform-form.ts";
import { ungroupNames } from "#/logic/unit-names.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { standsOf, ungroupUnit } from "#/shell/edit-unit.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_32: Base = { shape: "round", diameter: 32 };
const ROUND_25: Base = { shape: "round", diameter: 25 };
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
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

/** The skirmish unit of `state.coherency#in`: round 25 mm stands at (0, 0), (40, 0) and (80, 0). */
function chainOfThree() {
  const unit = unitOf(SPEARMEN, [A, B, C], { type: "skirmish", chain: 25, spread: 229 });
  const stands = [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, 40), standAt(C, ROUND_25, 80)];
  return { unit, stands };
}

function regiment() {
  const state = regimentOfSeven();
  const unit = state.units[0];
  if (unit === undefined) {
    throw new Error("No unit");
  }
  return { unit, stands: state.stands };
}

describe("reform form", () => {
  it("[unit.formation-dialog#skirmish] a close-order regiment switched to skirmish staggers in its 3 files", () => {
    const { unit, stands } = regiment();
    const fields = reformFormDefaults(unit, stands, "in");
    const skirmish = withReformChanges(
      unit,
      fields,
      withFormation(fields, "skirmish", reformFilesDefaults(unit, stands)),
    );

    expect(reformStaggers(unit, skirmish)).toBe(true);
    expect(redressShown(unit, skirmish)).toBe(false);
    expect(skirmish).toMatchObject({ formation: "skirmish", files: "3", chain: "1", spread: "9" });
    expect(readReformForm(unit, skirmish, stands, "in")).toEqual({
      errors: {},
      reform: {
        formation: { type: "skirmish", chain: 25, spread: 229 },
        face: "front",
        stagger: 3,
      },
    });
    expect(
      unitReformArgs(REGIMENT_UNIT_ID, {
        formation: { type: "skirmish", chain: 25, spread: 229 },
        face: "front",
        stagger: 3,
      }),
    ).toEqual({
      unitId: REGIMENT_UNIT_ID,
      formation: { type: "skirmish", chain: 25, spread: 229 },
      face: "front",
      stagger: 3,
    });
  });

  it("[unit.formation-dialog#centre] opens facing Front and reads 4 files", () => {
    const { unit, stands } = regiment();
    const fields = reformFormDefaults(unit, stands, "in");

    expect(fields).toMatchObject({ formation: "close-order", files: "3", face: "front" });
    expect(readReformForm(unit, { ...fields, files: "4" }, stands, "in")).toEqual({
      errors: {},
      reform: { formation: { type: "close-order", files: 4 }, face: "front" },
    });
  });

  it("[unit.reform-face#right] sends the chosen face", () => {
    const { unit, stands } = regiment();
    const fields = withReformChanges(unit, reformFormDefaults(unit, stands, "in"), {
      face: "right",
    });

    expect(faceLocked(unit, fields)).toBe(false);
    expect(readReformForm(unit, fields, stands, "in").reform).toEqual({
      formation: { type: "close-order", files: 3 },
      face: "right",
    });
  });

  it("limits a close-order unit's skirmish Files from 1 to its stand count", () => {
    const { unit, stands } = regiment();
    const fields = {
      ...reformFormDefaults(unit, stands, "in"),
      formation: "skirmish",
      files: "8",
    } as const;
    expect(readReformForm(unit, fields, stands, "in")).toEqual({
      errors: { files: "Enter a whole number from 1 to 7." },
      reform: null,
    });
  });

  it("[unit.redress#redress] a skirmish unit opens redressing in 3 files and sends them as stagger", () => {
    const { unit, stands } = chainOfThree();
    const fields = reformFormDefaults(unit, stands, "in");

    expect(fields).toMatchObject({
      formation: "skirmish",
      files: "3",
      redress: true,
      face: "front",
    });
    expect(redressShown(unit, fields)).toBe(true);
    expect(reformStaggers(unit, fields)).toBe(true);
    const chosen = withReformChanges(unit, fields, { files: "1", face: "right" });
    expect(readReformForm(unit, chosen, stands, "in").reform).toEqual({
      formation: { type: "skirmish", chain: 25, spread: 229 },
      face: "right",
      stagger: 1,
    });
  });

  it("redresses in no more files than the unit has stands", () => {
    const unit = unitOf(SPEARMEN, [A, B], { type: "skirmish", chain: 25, spread: 229 });
    const stands = [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, 40)];
    expect(reformFormDefaults(unit, stands, "in").files).toBe("2");
  });

  it("[unit.redress#untick] unticking forces Face to Front, locks it and stops staggering", () => {
    const { unit, stands } = chainOfThree();
    const back = withReformChanges(unit, reformFormDefaults(unit, stands, "in"), { face: "back" });

    const unticked = withReformChanges(unit, back, { redress: false });

    expect(unticked.face).toBe("front");
    expect(faceLocked(unit, unticked)).toBe(true);
    expect(reformStaggers(unit, unticked)).toBe(false);
    expect(withReformChanges(unit, unticked, { face: "left" }).face).toBe("front");
  });

  it("[unit.redress#close-order] a regiment never shows the checkbox", () => {
    const { unit, stands } = regiment();
    const fields = reformFormDefaults(unit, stands, "in");
    expect(redressShown(unit, fields)).toBe(false);
    expect(redressShown(unit, { ...fields, formation: "skirmish" })).toBe(false);
  });

  it("a skirmish unit choosing close order may face any way, and shows no checkbox", () => {
    const { unit, stands } = chainOfThree();
    const unticked = withReformChanges(unit, reformFormDefaults(unit, stands, "in"), {
      redress: false,
    });
    const closeOrder = withReformChanges(unit, unticked, { formation: "close-order" });
    expect(redressShown(unit, closeOrder)).toBe(false);
    expect(faceLocked(unit, closeOrder)).toBe(false);
    const left = withReformChanges(unit, closeOrder, { face: "left" });
    expect(withReformChanges(unit, left, { formation: "skirmish" }).face).toBe("front");
  });

  it("[unit.formation-dialog#skirmish-stays] a skirmish unit's new spread, unredressed, sends no stagger", () => {
    const { unit, stands } = chainOfThree();
    const fields = withReformChanges(unit, reformFormDefaults(unit, stands, "in"), {
      redress: false,
      spread: "10",
    });

    expect(readReformForm(unit, fields, stands, "in")).toEqual({
      errors: {},
      reform: { formation: { type: "skirmish", chain: 25, spread: 254 }, face: "front" },
    });
  });

  it("starts a skirmish unit from its chain and spread in the chosen units", () => {
    const unit = unitOf(SPEARMEN, [A, B], { type: "skirmish", chain: 51, spread: 152 });
    const stands = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 100)];
    expect(reformFormDefaults(unit, stands, "in")).toEqual({
      formation: "skirmish",
      files: "2",
      chain: "2",
      spread: "6",
      face: "front",
      redress: true,
    });
    expect(reformFormDefaults(unit, stands, "cm")).toMatchObject({
      chain: "5.1",
      spread: "15.2",
    });
  });

  it("allows Files from 1 to the number of stands", () => {
    const { unit, stands } = regiment();
    const fields = { ...reformFormDefaults(unit, stands, "in"), files: "8" };
    expect(readReformForm(unit, fields, stands, "in")).toEqual({
      errors: { files: "Enter a whole number from 1 to 7." },
      reform: null,
    });
  });

  it("[unit.files-range#monster] limits Files around a monster from 2 to 4", () => {
    const stands = [
      standAt(A, { shape: "rect", width: 20, depth: 20 }, 0),
      standAt(B, { shape: "rect", width: 20, depth: 20 }, 100),
      standAt("stand-M-0000000000000", { shape: "rect", width: 40, depth: 40 }, 200),
    ];
    const unit = unitOf(SPEARMEN, [A, B, "stand-M-0000000000000"], {
      type: "close-order",
      files: 5,
    });
    const fields = reformFormDefaults(unit, stands, "in");
    expect(readReformForm(unit, fields, stands, "in")).toEqual({
      errors: { files: "Enter a whole number from 2 to 4." },
      reform: null,
    });
    expect(readReformForm(unit, { ...fields, files: "2" }, stands, "in").reform?.formation).toEqual(
      { type: "close-order", files: 2 },
    );
  });

  it("mixed bases can't take close order", () => {
    const stands = [standAt(A, SQUARE_25, 0), standAt(B, ROUND_32, 100)];
    const unit = unitOf(SPEARMEN, [A, B], { type: "close-order", files: 2 });
    const fields = reformFormDefaults(unit, stands, "in");
    expect(readReformForm(unit, fields, stands, "in")).toEqual({
      errors: { formation: MIXED_BASES_MESSAGE },
      reform: null,
    });
  });

  it("reads a unit's stands in its order", () => {
    const store = createGameStore(tableWith(standAt(A, SQUARE_25, 0)));
    const unit = store.getState().units[0];
    expect(unit && standsOf(store, unit).map(({ id }) => id)).toEqual([A]);
  });
});
