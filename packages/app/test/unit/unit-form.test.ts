import { createGameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { idsFrom } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { type UnitFormFields, withFormation } from "#/logic/formation-form.ts";
import {
  NEW_UNIT_FILES,
  newUnitLayout,
  readUnitForm,
  type UnitSpec,
  unitAddArgs,
  unitFormDefaults,
} from "#/logic/unit-form.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { addUnitAtFocus } from "#/shell/add-unit.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_25: Base = { shape: "round", diameter: 25 };
const LONE = { type: "skirmish", chain: 25, spread: 229 } as const;

function form(changes: Partial<UnitFormFields> = {}, units: UnitsChoice = "in"): UnitFormFields {
  return { ...unitFormDefaults("Unit 2", 1, SQUARE_25, units), ...changes };
}

function errorsOf(changes: Partial<UnitFormFields>, units: UnitsChoice = "in") {
  return readUnitForm(form(changes, units), units);
}

describe("unit form defaults", () => {
  it("[unit.add-dialog#defaults] Square 25 mm, 10 stands, close order with 5 files, valid", () => {
    const fields = form();
    expect(fields).toMatchObject({
      name: "Unit 2",
      player: 1,
      base: SQUARE_25,
      stands: "10",
      formation: "close-order",
      files: "5",
    });
    expect(readUnitForm(fields, "in")).toEqual({
      errors: {},
      unit: {
        name: "Unit 2",
        player: 1,
        base: SQUARE_25,
        count: 10,
        formation: { type: "close-order", files: 5 },
        files: 5,
      },
    });
  });

  it("[unit.formation-fields#skirmish-files] choosing Skirmish resets Files to 3, Close order to 5", () => {
    const skirmish = withFormation(form({ files: "7" }), "skirmish", NEW_UNIT_FILES);
    expect(skirmish).toMatchObject({ formation: "skirmish", files: "3" });
    expect(withFormation(skirmish, "close-order", NEW_UNIT_FILES)).toMatchObject({
      formation: "close-order",
      files: "5",
    });
  });

  it("[unit.formation-fields#centimetres] skirmish defaults to 2.5 and 22.9 cm", () => {
    expect(form({}, "cm")).toMatchObject({ chain: "2.5", spread: "22.9" });
  });

  it("[unit.formation-fields#centimetres] Spread 2 cm below the chain disables the form", () => {
    const result = errorsOf({ formation: "skirmish", spread: "2" }, "cm");
    expect(result.errors).toEqual({ spread: "Spread must be at least the chain distance." });
    expect(result.unit).toBeNull();
  });

  it("[unit.formation-fields#centimetres] Chain 3.3 and Spread 15.6 cm are 33 and 156 mm", () => {
    const { unit } = errorsOf({ formation: "skirmish", chain: "3.3", spread: "15.6" }, "cm");
    expect(unit?.formation).toEqual({ type: "skirmish", chain: 33, spread: 156 });
  });

  it("skirmish defaults to 1 and 9 in, which convert to 25 and 229 mm", () => {
    expect(form()).toMatchObject({ chain: "1", spread: "9" });
    expect(errorsOf({ formation: "skirmish" }).unit?.formation).toEqual({
      type: "skirmish",
      chain: 25,
      spread: 229,
    });
  });

  it("converts 2.5 and 22.9 cm to 25 and 229 mm", () => {
    expect(errorsOf({ formation: "skirmish" }, "cm").unit?.formation).toEqual({
      type: "skirmish",
      chain: 25,
      spread: 229,
    });
  });
});

describe("unit form validation", () => {
  it("[unit.form-validation#invalid] a blank name gives the name message and no unit", () => {
    expect(errorsOf({ name: "   " })).toEqual({
      errors: { name: "Enter a name of 1 to 40 characters." },
      unit: null,
    });
  });

  it("[unit.form-validation#invalid] Stands 0, 101 and 12.5 give the stands message", () => {
    for (const stands of ["0", "101", "12.5"]) {
      expect(errorsOf({ stands })).toEqual({
        errors: { stands: "Enter a whole number from 1 to 100." },
        unit: null,
      });
    }
  });

  it("[unit.form-validation#invalid] Files 5 with 3 stands gives the files message", () => {
    expect(errorsOf({ stands: "3" })).toEqual({
      errors: { files: "Enter a whole number from 1 to 3." },
      unit: null,
    });
  });

  it("rejects a name over 40 characters, and trims the name it accepts", () => {
    expect(errorsOf({ name: "x".repeat(41) }).errors).toEqual({
      name: "Enter a name of 1 to 40 characters.",
    });
    expect(errorsOf({ name: `  ${"x".repeat(40)}  ` }).unit?.name).toBe("x".repeat(40));
  });

  it("leaves Files unchecked while Stands is invalid", () => {
    expect(errorsOf({ stands: "", files: "0" }).errors).toEqual({
      stands: "Enter a whole number from 1 to 100.",
    });
  });

  it("rejects Files 0, 2.5 and empty, in close order and in skirmish", () => {
    for (const formation of ["close-order", "skirmish"] as const) {
      for (const files of ["0", "2.5", ""]) {
        expect(errorsOf({ formation, files }).errors).toEqual({
          files: "Enter a whole number from 1 to 10.",
        });
      }
    }
  });

  it("checks a custom base's sizes for its shape", () => {
    expect(errorsOf({ base: "custom", shape: "rect", width: "301", depth: "0" }).errors).toEqual({
      width: "Enter a whole number from 1 to 300.",
      depth: "Enter a whole number from 1 to 300.",
    });
    expect(
      errorsOf({ base: "custom", shape: "round", diameter: "12.5", width: "0" }).errors,
    ).toEqual({
      diameter: "Enter a whole number from 1 to 300.",
    });
  });

  it("builds a custom rect, oval or round base", () => {
    const sizes = { width: "40", depth: "20", diameter: "32" };
    expect(errorsOf({ base: "custom", shape: "rect", ...sizes }).unit?.base).toEqual({
      shape: "rect",
      width: 40,
      depth: 20,
    });
    expect(errorsOf({ base: "custom", shape: "oval", ...sizes }).unit?.base).toEqual({
      shape: "oval",
      width: 40,
      depth: 20,
    });
    expect(errorsOf({ base: "custom", shape: "round", ...sizes }).unit?.base).toEqual({
      shape: "round",
      diameter: 32,
    });
  });
});

describe("coherency validation", () => {
  it("[unit.coherency-validation#range] Chain 0, 0.05 and 121 in give the range message", () => {
    for (const chain of ["0", "0.05", "121"]) {
      expect(errorsOf({ formation: "skirmish", chain })).toEqual({
        errors: { chain: "Enter a distance from 0.1 to 120 in." },
        unit: null,
      });
    }
  });

  it("allows 0.1 to 300 cm, and gives the cm message beyond", () => {
    expect(errorsOf({ formation: "skirmish", chain: "0.1", spread: "300" }, "cm").errors).toEqual(
      {},
    );
    expect(errorsOf({ formation: "skirmish", spread: "300.1" }, "cm").errors).toEqual({
      spread: "Enter a distance from 0.1 to 300 cm.",
    });
  });

  it("rejects empty, signed and exponent distances", () => {
    for (const spread of ["", "-1", "1e1", " 9"]) {
      expect(errorsOf({ formation: "skirmish", spread }).errors).toEqual({
        spread: "Enter a distance from 0.1 to 120 in.",
      });
    }
  });

  it("accepts Spread equal to Chain", () => {
    expect(errorsOf({ formation: "skirmish", chain: "4.5", spread: "4.5" }).errors).toEqual({});
  });
});

function spec(changes: Partial<UnitSpec>): UnitSpec {
  const formation = changes.formation ?? { type: "close-order", files: 5 };
  return {
    name: "Unit 2",
    player: 1,
    base: SQUARE_25,
    count: 10,
    formation,
    files: formation.type === "close-order" ? formation.files : 3,
    ...changes,
  };
}

describe("new unit layout", () => {
  it("[unit.skirmish-layout#gaps] staggers 10 round 25 mm stands in rows of 3, 4 and 3", () => {
    const { unit } = readUnitForm(
      withFormation(form({ base: ROUND_25 }), "skirmish", NEW_UNIT_FILES),
      "in",
    );
    if (unit === null) {
      throw new Error("the form should be valid");
    }
    expect(unit.formation).toEqual({ type: "skirmish", chain: 25, spread: 229 });
    expect(unit.files).toBe(3);
    expect(newUnitLayout(unit, { x: 0, y: 0 })).toEqual([
      { x: -37, y: 32 },
      { x: 0, y: 32 },
      { x: 37, y: 32 },
      { x: -55.5, y: 0 },
      { x: -18.5, y: 0 },
      { x: 18.5, y: 0 },
      { x: 55.5, y: 0 },
      { x: -37, y: -32 },
      { x: 0, y: -32 },
      { x: 37, y: -32 },
    ]);
  });

  it("[unit.skirmish-layout#files] staggers 5 round 25 mm stands in Files 2 as rows of 2 and 3", () => {
    const { unit } = errorsOf({
      base: ROUND_25,
      stands: "5",
      formation: "skirmish",
      files: "2",
    });
    if (unit === null) {
      throw new Error("the form should be valid");
    }
    expect(newUnitLayout(unit, { x: 0, y: 0 })).toEqual([
      { x: -18.5, y: 19.2 },
      { x: 18.5, y: 19.2 },
      { x: -37, y: -12.8 },
      { x: 0, y: -12.8 },
      { x: 37, y: -12.8 },
    ]);
  });

  it("[unit.add-place#focus] lays 6 stands in 3 files with the block centred on the point", () => {
    const unit = spec({ count: 6, formation: { type: "close-order", files: 3 } });
    expect(newUnitLayout(unit, { x: 300, y: 200 })).toEqual([
      { x: 275, y: 212.5 },
      { x: 300, y: 212.5 },
      { x: 325, y: 212.5 },
      { x: 275, y: 187.5 },
      { x: 300, y: 187.5 },
      { x: 325, y: 187.5 },
    ]);
  });

  it("[unit.add-place#single] puts a single skirmish stand on the rounded point", () => {
    const unit = spec({
      base: { shape: "round", diameter: 32 },
      count: 1,
      formation: LONE,
    });
    expect(newUnitLayout(unit, { x: 300.4, y: 199.6 })).toEqual([{ x: 300, y: 200 }]);
  });

  it("keeps rows a base depth apart when the stagger would be closer", () => {
    const unit = spec({
      base: { shape: "rect", width: 40, depth: 40 },
      count: 10,
      formation: { type: "skirmish", chain: 2, spread: 2 },
    });
    const rows = [...new Set(newUnitLayout(unit, { x: 0, y: 0 }).map(({ y }) => y))];
    expect(rows).toEqual([40, 0, -40]);
  });

  it("fills a short last row from the left", () => {
    const unit = spec({ base: ROUND_25, count: 9, formation: LONE });
    const layout = newUnitLayout(unit, { x: 0, y: 0 });
    const lastRow = layout.slice(7);
    const rowOfThree = layout.slice(0, 3);
    expect(lastRow.map(({ x }) => x)).toEqual(rowOfThree.slice(0, 2).map(({ x }) => x));
  });
});

describe("unit.add args", () => {
  it("[unit.add-place#focus] gives the unit and stands new IDs, in order, all facing 0", () => {
    const unit = spec({ count: 2, formation: { type: "close-order", files: 2 } });
    const ids = ["U", "A", "B"].map((letter) => letter.repeat(21));
    const positions = [
      { x: 0, y: 0 },
      { x: 25, y: 0 },
    ];
    expect(unitAddArgs(unit, positions, idsFrom(...ids))).toEqual({
      unit: {
        id: ids[0],
        name: "Unit 2",
        formation: { type: "close-order", files: 2 },
        standIds: [ids[1], ids[2]],
      },
      stands: [
        { id: ids[1], base: SQUARE_25, position: { x: 0, y: 0 }, facing: 0 },
        { id: ids[2], base: SQUARE_25, position: { x: 25, y: 0 }, facing: 0 },
      ],
    });
  });

  it("[player.add-field#remember] gives the unit the chosen player; Player 1 stores no field", () => {
    const positions = [{ x: 0, y: 0 }];
    const ids = () => idsFrom("U".repeat(21), "A".repeat(21));
    expect(unitAddArgs(spec({ count: 1, player: 2 }), positions, ids()).unit.player).toBe(2);
    expect(unitAddArgs(spec({ count: 1, player: 1 }), positions, ids()).unit).not.toHaveProperty(
      "player",
    );
  });
});

describe("adding a unit at the focus", () => {
  it("[unit.add-place#nearest] a stand at a taken focus goes to (0, -25), touching the first, selected", () => {
    const store = createGameStore(createNewGame());
    const camera = createCameraStore({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 });
    const selection = createSelectionStore();
    const known = store.getState().stands.length;
    const unit = spec({ count: 1, formation: { type: "close-order", files: 1 } });

    expect(addUnitAtFocus({ store, camera, selection }, unit)).toBe(true);

    const { stands, units } = store.getState();
    expect(stands.slice(known).map(({ position }) => position)).toEqual([{ x: 0, y: -25 }]);
    expect(selection.getSelection()).toEqual({ kind: "units", ids: [units.at(-1)?.id] });
  });
});
