import { describe, expect, it } from "vitest";
import {
  CAMP_DEPTH_ERROR,
  CAMP_FORM_DEFAULTS,
  CAMP_WIDTH_ERROR,
  readCampForm,
} from "#/logic/triumph/camp-form.ts";

describe("the camp's fields", () => {
  it("[camp.fields#swap] start at Width 4.0 and Depth 2.0 MU", () => {
    expect(CAMP_FORM_DEFAULTS).toEqual({ width: "4.0", depth: "2.0" });
  });

  it.each(["3.9", "16.1", "5.25"])("[camp.fields#ranges] refuses Width %j", (width) => {
    expect(readCampForm("camp", { width, depth: "2.0" })).toEqual({
      errors: { width: CAMP_WIDTH_ERROR },
      camp: null,
    });
    expect(CAMP_WIDTH_ERROR).toBe("Enter a width from 4 to 16 MU.");
  });

  it.each(["0.9", "4.1"])("[camp.fields#ranges] refuses Depth %j", (depth) => {
    expect(readCampForm("camp", { width: "16", depth })).toEqual({
      errors: { depth: CAMP_DEPTH_ERROR },
      camp: null,
    });
    expect(CAMP_DEPTH_ERROR).toBe("Enter a depth from 1 to 4 MU.");
  });

  it("[camp.fields#ranges] accepts Width 16 with Depth 2.0, and with Depth 1", () => {
    expect(readCampForm("camp", { width: "16", depth: "2.0" })).toEqual({
      errors: {},
      camp: { camp: "camp", width: 320, depth: 40 },
    });
    expect(readCampForm("camp", { width: "16", depth: "1" })).toEqual({
      errors: {},
      camp: { camp: "camp", width: 320, depth: 20 },
    });
  });

  it("[camp.add#sized] Width 7.5 and Depth 2 make a 150 × 40 mm base", () => {
    expect(readCampForm("fortified-camp", { width: "7.5", depth: "2" }).camp).toEqual({
      camp: "fortified-camp",
      width: 150,
      depth: 40,
    });
  });
});
