import { describe, expect, it } from "vitest";
import { SIDE_COLOURS } from "#/logic/side-colours.ts";

describe("side colours", () => {
  it("[deploy.render] colours sides a, b and neutral", () => {
    expect(SIDE_COLOURS).toEqual({ a: "#d64545", b: "#3d6fd6", neutral: "#9e9e9e" });
  });
});
