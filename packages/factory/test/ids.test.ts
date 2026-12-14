import { describe, expect, it } from "vitest";
import {
  citationsIn,
  isRequirementId,
  isScenarioId,
  parseHeaderId,
  parseIdList,
  requirementOf,
  testNameIds,
} from "../src/ids.ts";

describe("ids", () => {
  it("accepts well-formed requirement and scenario IDs", () => {
    expect(isRequirementId("measure.distance")).toBe(true);
    expect(isRequirementId("los.blocked-by-terrain")).toBe(true);
    expect(isScenarioId("measure.distance#units")).toBe(true);
  });

  it("rejects malformed IDs", () => {
    expect(isRequirementId("Measure.distance")).toBe(false);
    expect(isRequirementId("measure")).toBe(false);
    expect(isRequirementId("a.b.c")).toBe(false);
    expect(isScenarioId("measure.distance")).toBe(false);
    expect(isScenarioId("measure.distance#")).toBe(false);
  });

  it("splits a bracketed ID off a header", () => {
    expect(parseHeaderId("[measure.distance] Measure it")).toEqual({
      id: "measure.distance",
      name: "Measure it",
    });
    expect(parseHeaderId("Measure it")).toEqual({ id: undefined, name: "Measure it" });
  });

  it("finds the requirement of a scenario", () => {
    expect(requirementOf("measure.distance#units")).toBe("measure.distance");
  });

  it("finds req: citations in code, one or several", () => {
    expect(citationsIn("// req: measure.distance")).toEqual(["measure.distance"]);
    expect(citationsIn("# req: a.b, c.d")).toEqual(["a.b", "c.d"]);
    expect(citationsIn("const request = 1;")).toEqual([]);
  });

  it("[trace.tests#leading] reads only the leading IDs of a test name", () => {
    expect(testNameIds("[measure.distance#units] shows cm")).toEqual(["measure.distance#units"]);
    expect(testNameIds("[a.b#c] [a.b#d] both")).toEqual(["a.b#c", "a.b#d"]);
    expect(testNameIds("shows [a.b#c] later")).toEqual([]);
  });

  it("parses ID lists from tickets", () => {
    expect(parseIdList("`a.b#c`, a.b#d  e.f#g")).toEqual(["a.b#c", "a.b#d", "e.f#g"]);
  });
});
