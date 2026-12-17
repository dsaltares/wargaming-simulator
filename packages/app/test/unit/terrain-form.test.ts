import { describe, expect, it } from "vitest";
import {
  type AreaFormFields,
  canConfirm,
  changed,
  editedSize,
  readTerrainForm,
  terrainFormDefaults,
  terrainFormFields,
} from "#/logic/terrain-form.ts";

const HILL = {
  type: "area",
  outline: "oval",
  width: 305,
  depth: 203,
  height: 38,
} as const;

function hillFields(changes: Partial<AreaFormFields>): AreaFormFields {
  return { ...(terrainFormDefaults("hill", "in") as AreaFormFields), ...changes };
}

describe("terrain form defaults", () => {
  it("[gallery.area] fills a hill with Oval, 12.0, 8.0 and 1.5 in", () => {
    expect(terrainFormDefaults("hill", "in")).toEqual({
      type: "area",
      outline: "oval",
      width: "12.0",
      depth: "8.0",
      height: "1.5",
    });
  });

  it("[gallery.area] a Width of 18 in adds an oval hill 457 × 203 mm, 38 mm tall", () => {
    expect(readTerrainForm(hillFields({ width: "18" }), "in")).toEqual({
      errors: {},
      size: { type: "area", outline: "oval", width: 457, depth: 203, height: 38 },
    });
  });

  it("[gallery.path] fills a river's Width with 10.2 cm and reads 15 as 150 mm", () => {
    expect(terrainFormDefaults("river", "cm")).toEqual({ type: "path", width: "10.2" });
    expect(readTerrainForm({ type: "path", width: "15" }, "cm")).toEqual({
      errors: {},
      size: { type: "path", width: 150 },
    });
  });

  it("[gallery.area] has no Height for areas other than hills, and no fields for models", () => {
    expect(terrainFormDefaults("wood", "in")).toEqual({
      type: "area",
      outline: "oval",
      width: "10.0",
      depth: "8.0",
    });
    expect(terrainFormDefaults("house", "in")).toBeNull();
  });

  it("[terrain-edit.dialog] fills the fields from a piece's size", () => {
    expect(terrainFormFields(HILL, "cm")).toEqual({
      type: "area",
      outline: "oval",
      width: "30.5",
      depth: "20.3",
      height: "3.8",
    });
  });
});

describe("terrain form validation", () => {
  const SizeIn = "Enter a size from 2 to 48 in.";
  const HeightIn = "Enter a height from 0.4 to 6 in.";

  it("[terrain-form.validation#ranges] shows the inch messages and disables Add while any is shown", () => {
    for (const width of ["1.9", "48.1", "2.55"]) {
      const result = readTerrainForm(hillFields({ width }), "in");
      expect(result.errors).toEqual({ width: SizeIn });
      expect(canConfirm(result)).toBe(false);
    }
    const fixedWidth = readTerrainForm(hillFields({ width: "2" }), "in");
    expect(fixedWidth.errors).toEqual({});
    expect(canConfirm(fixedWidth)).toBe(true);
    const tallHill = readTerrainForm(hillFields({ width: "2", height: "7" }), "in");
    expect(tallHill.errors).toEqual({ height: HeightIn });
    expect(canConfirm(tallHill)).toBe(false);
  });

  it("[terrain-form.validation] shows the centimetre messages", () => {
    const area = { type: "area", outline: "oval", width: "4.9", depth: "120.1", height: "15.1" };
    expect(readTerrainForm(area as AreaFormFields, "cm").errors).toEqual({
      width: "Enter a size from 5 to 120 cm.",
      depth: "Enter a size from 5 to 120 cm.",
      height: "Enter a height from 1 to 15 cm.",
    });
    expect(readTerrainForm({ type: "path", width: "30.1" }, "cm").errors).toEqual({
      width: "Enter a width from 1 to 30 cm.",
    });
    expect(readTerrainForm({ type: "path", width: "12.1" }, "in").errors).toEqual({
      width: "Enter a width from 0.4 to 12 in.",
    });
  });

  it("[terrain-form.validation] rejects text that is not a number", () => {
    for (const width of ["", "abc", "-3", "1e1", "3."]) {
      expect(canConfirm(readTerrainForm(hillFields({ width }), "in"))).toBe(false);
    }
  });

  it("[terrain-form.validation] converts the range ends to whole mm with Math.round", () => {
    expect(
      readTerrainForm(hillFields({ width: "48", depth: "2", height: "0.4" }), "in").size,
    ).toEqual({ type: "area", outline: "oval", width: 1219, depth: 51, height: 10 });
    expect(readTerrainForm({ type: "path", width: "0.4" }, "in").size).toEqual({
      type: "path",
      width: 10,
    });
  });
});

describe("terrain form changes", () => {
  it("[terrain-edit.dialog] a Height of 3 in is a change to 76 mm", () => {
    const after = readTerrainForm(
      { ...(terrainFormFields(HILL, "in") as AreaFormFields), height: "3" },
      "in",
    );
    expect(after.size).toEqual({ ...HILL, height: 76 });
    expect(changed(HILL, after.size ?? HILL)).toBe(true);
  });

  it("[terrain-edit.dialog] the unchanged fields are no change, an outline or width is", () => {
    const same = readTerrainForm(terrainFormFields(HILL, "in"), "in").size;
    expect(same).toEqual(HILL);
    expect(changed(HILL, HILL)).toBe(false);
    expect(changed(HILL, { ...HILL, outline: "blob-1" })).toBe(true);
    expect(changed({ type: "path", width: 102 }, { type: "path", width: 102 })).toBe(false);
    expect(changed({ type: "path", width: 102 }, { type: "path", width: 152 })).toBe(true);
  });

  it("[terrain-edit.dialog] a field left as shown keeps the piece's exact mm", () => {
    const before = { ...HILL, width: 100 };
    const shown = terrainFormFields(before, "in");
    const fields = { ...shown, height: "3" } as AreaFormFields;
    const after = readTerrainForm(fields, "in").size ?? before;
    expect(after.type === "area" && after.width).toBe(99);
    expect(editedSize(before, shown, shown, readTerrainForm(shown, "in").size ?? before)).toEqual(
      before,
    );
    expect(editedSize(before, shown, fields, after)).toEqual({ ...before, height: 76 });
  });

  it("[terrain-edit.dialog] a path's Width left as shown keeps its width, a new one replaces it", () => {
    const before = { type: "path", width: 100 } as const;
    const shown = terrainFormFields(before, "in");
    const typed = { type: "path", width: "4" } as const;
    expect(editedSize(before, shown, shown, { type: "path", width: 99 })).toEqual(before);
    expect(editedSize(before, shown, typed, { type: "path", width: 102 })).toEqual({
      type: "path",
      width: 102,
    });
  });
});
