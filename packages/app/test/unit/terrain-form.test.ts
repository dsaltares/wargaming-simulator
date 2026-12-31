import { createGameStore } from "@wargaming/core/game-store.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { PACK_TERRAIN } from "#/logic/packs/terrain.ts";
import {
  type AreaFormFields,
  canConfirm,
  changed,
  EDGE_NAMES,
  editedSize,
  genericLimits,
  readTerrainForm,
  terrainFormDefaults,
  terrainFormFields,
  terrainLimits,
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
  it("[terrain-edit.dialog#hill] a Height of 3 in is a change to 76 mm, which resizes the hill", () => {
    expect(terrainFormFields(HILL, "in")).toMatchObject({ width: "12.0", depth: "8.0" });
    const after = readTerrainForm(
      { ...(terrainFormFields(HILL, "in") as AreaFormFields), height: "3" },
      "in",
    );
    expect(after.size).toEqual({ ...HILL, height: 76 });
    expect(changed(HILL, after.size ?? HILL)).toBe(true);

    const id = "HiLLAAq8_Pw3rTz-k7Ld5";
    const hill = { id, kind: "hill", position: { x: 0, y: 0 }, facing: 0, size: HILL } as const;
    const store = createGameStore({ ...createNewGame(), terrain: [hill] });
    const size = { ...HILL, height: 76 };
    expect(store.dispatch({ type: "terrain.resize", args: { terrainId: id, size } }).ok).toBe(true);
    expect(store.getState().terrain).toEqual([{ ...hill, size }]);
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
    expect(terrainFormFields(before, "cm")).toEqual({ type: "path", width: "10.0" });
    expect(editedSize(before, shown, shown, { type: "path", width: 99 })).toEqual(before);
    expect(editedSize(before, shown, typed, { type: "path", width: 102 })).toEqual({
      type: "path",
      width: 102,
    });
  });

  it("[terrain-edit.dialog] a path's Width of 31 cm shows its message and can't be saved; 15 is 150 mm", () => {
    const bad = readTerrainForm({ type: "path", width: "31" }, "cm");
    expect(bad.errors).toEqual({ width: "Enter a width from 1 to 30 cm." });
    expect(canConfirm(bad)).toBe(false);
    expect(readTerrainForm({ type: "path", width: "15" }, "cm").size).toEqual({
      type: "path",
      width: 150,
    });
  });
});

describe("a coast's form", () => {
  const Coast = { type: "coast", depth: 40 } as const;

  it("[gallery.coast] fills Depth with the kind's default and reads it in whole mm", () => {
    expect(terrainFormDefaults("coast", "in")).toEqual({ type: "coast", depth: "2.0" });
    expect(readTerrainForm({ type: "coast", depth: "4" }, "in")).toEqual({
      errors: {},
      size: { type: "coast", depth: 102 },
    });
    expect(readTerrainForm({ type: "coast", depth: "6" }, "cm").size).toEqual({
      type: "coast",
      depth: 60,
    });
  });

  it("[gallery.coast] names the edges Left, Right, Far and Near, in the order offered", () => {
    expect(PACK_TERRAIN.generic.coastEdges.map((edge) => EDGE_NAMES[edge])).toEqual([
      "Left",
      "Right",
      "Far",
      "Near",
    ]);
  });

  it("[gallery.coast#far] a Depth out of range shows the message in inches, centimetres and MU", () => {
    const cases = [
      ["in", "0.7", "Enter a depth from 0.8 to 12 in."],
      ["in", "12.1", "Enter a depth from 0.8 to 12 in."],
      ["cm", "1.9", "Enter a depth from 2 to 30 cm."],
      ["cm", "30.1", "Enter a depth from 2 to 30 cm."],
      ["mu", "1.4", "Enter a depth from 1.5 to 3 MU."],
      ["mu", "3.1", "Enter a depth from 1.5 to 3 MU."],
    ] as const;
    for (const [units, depth, message] of cases) {
      const result = readTerrainForm({ type: "coast", depth }, units);
      expect(result.errors).toEqual({ depth: message });
      expect(canConfirm(result)).toBe(false);
    }
    expect(readTerrainForm({ type: "coast", depth: "3" }, "mu").size).toEqual({
      type: "coast",
      depth: 60,
    });
  });

  it("[terrain-edit.dialog#coast] shows a coast's depth alone, and only a new depth is a change", () => {
    expect(terrainFormFields(Coast, "mu")).toEqual({ type: "coast", depth: "2.0" });
    expect(terrainFormFields(Coast, "cm")).toEqual({ type: "coast", depth: "4.0" });
    expect(changed(Coast, Coast)).toBe(false);
    expect(changed(Coast, { type: "coast", depth: 60 })).toBe(true);
    const before = { type: "coast", depth: 52 } as const;
    const shown = terrainFormFields(before, "in");
    const read = readTerrainForm(shown, "in").size ?? before;
    expect(read).toEqual({ type: "coast", depth: 51 });
    expect(editedSize(before, shown, shown, read)).toEqual(before);
  });
});

describe("Triumph! streams, roads and coasts", () => {
  it("[pack.terrain-ranges#river] a stream starts at 1.5 MU and takes 1 to 2 MU", () => {
    const limits = terrainLimits("triumph", "river", "mu");

    expect(terrainFormDefaults("river", "mu", "triumph")).toEqual({ type: "path", width: "1.5" });
    for (const width of ["0.9", "2.1"]) {
      const result = readTerrainForm({ type: "path", width }, "mu", limits);
      expect(result.errors).toEqual({ width: "Enter a width from 1 to 2 MU." });
      expect(canConfirm(result)).toBe(false);
    }
    expect(readTerrainForm({ type: "path", width: "2" }, "mu", limits).size).toEqual({
      type: "path",
      width: 40,
    });
  });

  it("[pack.terrain-ranges] a road starts at 1.0 MU and takes 0.5 to 1 MU", () => {
    const limits = terrainLimits("triumph", "road", "mu");

    expect(terrainFormDefaults("road", "mu", "triumph")).toEqual({ type: "path", width: "1.0" });
    for (const width of ["1.1", "0.4"]) {
      const result = readTerrainForm({ type: "path", width }, "mu", limits);
      expect(result.errors).toEqual({ width: "Enter a width from 0.5 to 1 MU." });
      expect(canConfirm(result)).toBe(false);
    }
    expect(canConfirm(readTerrainForm({ type: "path", width: "0.5" }, "mu", limits))).toBe(true);
  });

  it("[pack.terrain-ranges#coast] a coast starts at 2.0 MU, takes 1.5 to 3 MU and lies on the left or right edge", () => {
    const limits = terrainLimits("triumph", "coast", "mu");

    expect(terrainFormDefaults("coast", "mu", "triumph")).toEqual({ type: "coast", depth: "2.0" });
    expect(readTerrainForm({ type: "coast", depth: "3.1" }, "mu", limits).errors).toEqual({
      depth: "Enter a depth from 1.5 to 3 MU.",
    });
    expect(PACK_TERRAIN.triumph.coastEdges).toEqual(["left", "right"]);
    expect(PACK_TERRAIN.generic.coastEdges).toEqual(["left", "right", "far", "near"]);
  });

  it("[pack.terrain-ranges] kinds Triumph! doesn't offer, and Generic games, keep the MU ranges of the units", () => {
    expect(terrainLimits("triumph", "pipeline", "mu")).toEqual(genericLimits("mu"));
    expect(terrainLimits("generic", "river", "mu")).toEqual(genericLimits("mu"));
    expect(terrainFormDefaults("river", "mu")).toEqual({ type: "path", width: "5.1" });
  });
});
