import { describe, expect, it } from "vitest";
import { hexToLinear } from "#/logic/linear-colour.ts";
import { skyColour, skyOfMat } from "#/logic/sky.ts";

describe("linear colours", () => {
  it("[sky.ground#down] reads #rrggbb colours as linear components", () => {
    expect(hexToLinear("#ffffff")).toEqual({ r: 1, g: 1, b: 1 });
    expect(hexToLinear("#000000")).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToLinear("#bc0000").r).toBeCloseTo(0.5, 2);
    expect(() => hexToLinear("red")).toThrow("Not a #rrggbb colour");
  });

  it("[sky.ground#seam] a direction of no length is taken as the horizon", () => {
    const sky = skyOfMat("grass");
    expect(skyColour(sky, { x: 0, y: 0, z: 0 })).toEqual(skyColour(sky, { x: 1, y: 0, z: 0 }));
  });
});
