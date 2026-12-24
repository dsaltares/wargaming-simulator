import { halfPointsOf } from "@wargaming/core/triumph/army.ts";
import { describe, expect, it } from "vitest";
import { pointsText } from "#/logic/triumph/points.ts";

describe("the text of points", () => {
  it('[army.points#half] reads the knights and the cheaper knights as "4 points" and "3.5 points"', () => {
    const troops = [{ type: "knights" }, { type: "knights", halfPoints: 7 }] as const;

    expect(troops.map((troop) => pointsText(halfPointsOf(troop)))).toEqual([
      "4 points",
      "3.5 points",
    ]);
  });

  it("is in the plural for one point", () => {
    expect(pointsText(2)).toBe("1 points");
  });
});
