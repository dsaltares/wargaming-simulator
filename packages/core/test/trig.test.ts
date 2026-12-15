import { describe, expect, it } from "vitest";
import { cosF, sinF } from "../src/model/trig.ts";
import { facingsNearMidpoint } from "./trig-margin.ts";

const FACINGS = Array.from({ length: 3600 }, (_, facing) => facing);

describe("deterministic sine and cosine of facings", () => {
  it("[state.trig#exact] gives exact values at notable facings, with no -0", () => {
    const notable = [0, 300, 450, 600, 900, 1800, 2700].map((f) => [f, sinF(f), cosF(f)]);
    expect(notable).toEqual([
      [0, 0, 1],
      [300, 0.5, 0.866025404],
      [450, 707106781e-9, 707106781e-9],
      [600, 0.866025404, 0.5],
      [900, 1, 0],
      [1800, 0, -1],
      [2700, -1, 0],
    ]);
    for (const value of notable.flat()) {
      expect(Object.is(value, -0)).toBe(false);
    }
  });

  it("[state.trig#symmetry] sin f = cos(f + 2700) and sin(f + 1800) = −sin f, exactly", () => {
    const quarterTurn = FACINGS.filter((f) => !Object.is(sinF(f), cosF((f + 2700) % 3600)));
    const halfTurn = FACINGS.filter((f) => !Object.is(sinF((f + 1800) % 3600), -sinF(f) + 0));
    expect(quarterTurn).toEqual([]);
    expect(halfTurn).toEqual([]);
  });

  it("[state.trig#margin] lies at least 10⁻¹³ from every 9-decimal rounding midpoint", () => {
    expect(facingsNearMidpoint()).toEqual([]);
  });

  it("has no value outside facings 0–3599", () => {
    expect(sinF(3600)).toBeNaN();
    expect(cosF(-1)).toBeNaN();
  });
});
