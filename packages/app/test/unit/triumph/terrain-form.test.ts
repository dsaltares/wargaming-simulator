import { describe, expect, it } from "vitest";
import { canConfirm, terrainFormFields } from "#/logic/terrain-form.ts";
import {
  acrossError,
  chooseSizeOrShape,
  editedTriumphArea,
  readTriumphAreaForm,
  type TriumphAreaFields,
  triumphAreaDefaults,
  triumphAreaFields,
  usesTriumphAreaForm,
} from "#/logic/triumph/terrain-form.ts";

const HEIGHT_ERROR = "Enter a height from 0.5 to 7.5 MU.";

function wood(changes: Partial<TriumphAreaFields>): TriumphAreaFields {
  return { ...triumphAreaDefaults("wood"), ...changes };
}

describe("the Triumph! area form", () => {
  it("[pack.terrain-fields] Triumph!'s areas use its form; a pond, a coast, a path and any Generic area do not", () => {
    expect(usesTriumphAreaForm("triumph", "hill")).toBe(true);
    expect(usesTriumphAreaForm("triumph", "village")).toBe(true);
    expect(usesTriumphAreaForm("triumph", "pond")).toBe(false);
    expect(usesTriumphAreaForm("triumph", "coast")).toBe(false);
    expect(usesTriumphAreaForm("triumph", "river")).toBe(false);
    expect(usesTriumphAreaForm("triumph", "ford")).toBe(false);
    expect(usesTriumphAreaForm("generic", "hill")).toBe(false);
  });

  it("[pack.terrain] a pond of 200 × 150 mm in a Triumph! game shows Outline, Width and Depth in MU", () => {
    const pond = { type: "area", outline: "oval", width: 200, depth: 150 } as const;
    expect(terrainFormFields(pond, "mu")).toEqual({
      type: "area",
      outline: "oval",
      width: "10.0",
      depth: "7.5",
    });
  });

  it.each(["hill", "wooded-hill", "wood", "field", "rough", "dunes", "oasis", "village"] as const)(
    "[pack.terrain-fields] a new %s is Small, Ordinary, 7.0 × 6.0, with no message",
    (kind) => {
      const fields = triumphAreaDefaults(kind);
      expect(usesTriumphAreaForm("triumph", kind)).toBe(true);
      expect(fields).toMatchObject({
        size: "small",
        shape: "ordinary",
        width: "7.0",
        depth: "6.0",
      });
      const result = readTriumphAreaForm(fields);
      expect(result.errors).toEqual({});
      expect(canConfirm(result)).toBe(true);
    },
  );

  it("[pack.terrain-fields] a new piece is Small, Ordinary, with its outline, and a hill's Height is 1.0, a steep hill's 1.5", () => {
    expect(triumphAreaDefaults("hill")).toEqual({
      size: "small",
      shape: "ordinary",
      outline: "oval",
      width: "7.0",
      depth: "6.0",
      height: "1.0",
    });
    expect(triumphAreaDefaults("steep-hill").height).toBe("1.5");
    expect(triumphAreaDefaults("marsh")).toEqual({
      size: "small",
      shape: "ordinary",
      outline: "blob-1",
      width: "7.0",
      depth: "6.0",
    });
  });

  it("[pack.terrain-fields#edge] Large sets 12.0 × 8.0, Edge then 12.0 × 5.0, keeping Height; Ordinary brings the outline back", () => {
    const hill = { ...triumphAreaDefaults("steep-hill"), outline: "blob-2" as const };
    const large = chooseSizeOrShape(hill, { size: "large" });
    expect(large).toMatchObject({ width: "12.0", depth: "8.0", height: "1.5" });
    const edge = chooseSizeOrShape({ ...large, height: "2.0" }, { shape: "edge" });
    expect(edge).toMatchObject({ width: "12.0", depth: "5.0", height: "2.0" });
    expect(readTriumphAreaForm(edge)).toEqual({
      errors: {},
      size: { type: "area", outline: "half-oval", width: 240, depth: 100, height: 40 },
    });
    expect(chooseSizeOrShape(edge, { shape: "ordinary" }).outline).toBe("blob-2");
  });

  it("[pack.terrain-sizes#ranges] the bad sizes of each Size and Shape show their messages", () => {
    const read = (changes: Partial<TriumphAreaFields>) => readTriumphAreaForm(wood(changes));
    expect(read({ width: "8.1" })).toEqual({
      errors: { width: "Enter a width from 4 to 8 MU." },
      size: null,
    });
    expect(read({ size: "large", width: "12", depth: "5.9" }).errors).toEqual({
      depth: "Enter a depth from 6 to 8 MU.",
    });
    expect(read({ shape: "edge", width: "5.9", depth: "3" }).errors).toEqual({
      width: "Enter a width from 6 to 12 MU.",
    });
    expect(read({ size: "large", shape: "edge", width: "12", depth: "6.1" }).errors).toEqual({
      depth: "Enter a depth from 3 to 6 MU.",
    });
  });

  it("[pack.terrain-across#blob] a Small Irregular 1 at 4 × 4 is too narrow; at 7 × 6, or as an oval, it is not", () => {
    const marsh = triumphAreaDefaults("marsh");
    expect(readTriumphAreaForm(marsh).errors).toEqual({});
    expect(readTriumphAreaForm({ ...marsh, width: "4", depth: "4" })).toEqual({
      errors: { depth: acrossError("small") },
      size: null,
    });
    expect(acrossError("small")).toBe(
      "Irregular outlines are narrower than their width and depth. This one must be at least 4 MU across.",
    );
    expect(
      readTriumphAreaForm({ ...marsh, width: "4", depth: "4", outline: "oval" }).errors,
    ).toEqual({});
  });

  it("[pack.terrain-across] the across message waits for Width and Depth to be in range, and a Large one needs 6 MU", () => {
    const marsh = triumphAreaDefaults("marsh");
    expect(readTriumphAreaForm({ ...marsh, width: "3", depth: "4" }).errors).toEqual({
      width: "Enter a width from 4 to 8 MU.",
    });
    expect(
      readTriumphAreaForm({ ...marsh, size: "large", width: "6", depth: "6" }).errors.depth,
    ).toBe(acrossError("large"));
  });

  it("[pack.terrain-ranges#hill] a Height of 0.4 shows its message and 2 makes a hill 40 mm tall", () => {
    const hill = triumphAreaDefaults("hill");
    expect(readTriumphAreaForm({ ...hill, height: "0.4" })).toEqual({
      errors: { height: HEIGHT_ERROR },
      size: null,
    });
    expect(readTriumphAreaForm({ ...hill, height: "2" }).size).toEqual({
      type: "area",
      outline: "oval",
      width: 140,
      depth: 120,
      height: 40,
    });
  });

  it("[pack.terrain-edit#sizes] pieces of 140 × 120, 200 × 160 and 305 × 203 mm read Small, Large and Large", () => {
    const oval = (width: number, depth: number) =>
      ({ type: "area", outline: "oval", width, depth }) as const;
    expect(triumphAreaFields("wood", oval(140, 120))).toEqual({
      size: "small",
      shape: "ordinary",
      outline: "oval",
      width: "7.0",
      depth: "6.0",
    });
    expect(triumphAreaFields("wood", oval(200, 160)).size).toBe("large");
    const illegal = triumphAreaFields("wood", oval(305, 203));
    expect(illegal).toMatchObject({ size: "large", shape: "ordinary", outline: "oval" });
    expect(readTriumphAreaForm(illegal)).toEqual({
      errors: {
        width: "Enter a width from 6 to 12 MU.",
        depth: "Enter a depth from 6 to 8 MU.",
      },
      size: null,
    });
  });

  it("[pack.terrain-edit] a half oval reads Edge with the kind's outline, and a too-narrow Small blob reads Large", () => {
    expect(
      triumphAreaFields("hill", {
        type: "area",
        outline: "half-oval",
        width: 180,
        depth: 60,
        height: 30,
      }),
    ).toEqual({
      size: "small",
      shape: "edge",
      outline: "oval",
      width: "9.0",
      depth: "3.0",
      height: "1.5",
    });
    expect(
      triumphAreaFields("marsh", { type: "area", outline: "blob-1", width: 80, depth: 80 }).size,
    ).toBe("large");
  });

  it("[pack.terrain-edit] untouched fields keep the piece's exact mm", () => {
    const before = { type: "area", outline: "oval", width: 141, depth: 119, height: 21 } as const;
    const shown = triumphAreaFields("hill", before);
    const fields = { ...shown, height: "2" };
    const after = readTriumphAreaForm(fields).size;
    if (after?.type !== "area") {
      throw new Error("expected an area");
    }
    expect(editedTriumphArea(before, shown, fields, after)).toEqual({ ...before, height: 40 });
    expect(editedTriumphArea(before, shown, shown, after)).toEqual(before);
  });
});
