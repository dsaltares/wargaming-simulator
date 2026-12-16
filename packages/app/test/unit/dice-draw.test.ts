import type { Roll } from "@wargaming/core/model/dice.ts";
import { describe, expect, it } from "vitest";
import { drawReroll, drawRoll } from "#/logic/dice-draw.ts";

function source(...values: number[]): () => number {
  const queue = [...values];
  return () => {
    const value = queue.shift();
    if (value === undefined) {
      throw new Error("The random source ran out");
    }
    return value;
  };
}

describe("drawRoll", () => {
  it("[dice.draw#order] draws each face, a Scatter heading, then the seed, redrawing biased values", () => {
    const next = source(4294967295, 9, 3601, 4294967000, 42, 77);
    expect(drawRoll(["d6", "scatter"], null, next)).toEqual({
      dice: [
        { kind: "d6", face: 4 },
        { kind: "scatter", face: 2, heading: 42 },
      ],
      target: null,
      seed: 77,
    });
  });

  it("keeps the target and accepts the largest unbiased values", () => {
    const next = source(4294967291, 4294965599, 4294967295);
    expect(drawRoll(["scatter"], 5, next)).toEqual({
      dice: [{ kind: "scatter", face: 6, heading: 3599 }],
      target: 5,
      seed: 4294967295,
    });
  });
});

describe("drawReroll", () => {
  const latest: Roll = {
    dice: [
      { kind: "d6", face: 1 },
      { kind: "d6", face: 4 },
      { kind: "d6", face: 2 },
      { kind: "d6", face: 6 },
      { kind: "artillery", face: 3 },
    ],
    target: 4,
    reroll: null,
  };

  it("[dice.draw#reroll] draws faces for the picked dice only, then the seed", () => {
    expect(drawReroll(latest, "failed", source(0, 11, 5))).toEqual({
      which: "failed",
      faces: [1, 6],
      seed: 5,
    });
  });

  it("redraws a biased face on a reroll", () => {
    expect(drawReroll(latest, "successes", source(4294967292, 2, 3, 8))).toEqual({
      which: "successes",
      faces: [3, 4],
      seed: 8,
    });
  });
});
