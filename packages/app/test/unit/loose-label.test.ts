import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { newGame } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { looseLabel } from "#/logic/loose-label.ts";

const O = "L1ooseXq8_Pw3rTz-k7L5";
const X = "B1astXXq8_Pw3rTz-k7L5";

const looseTokens: LooseToken[] = [
  { id: O, kind: "objective", position: { x: 200, y: 0 }, number: 2 },
  { id: X, kind: "blast", position: { x: -200, y: 0 } },
];

describe("the loose token label", () => {
  it("[loose.label#hover] reads the kind name and number, over the token", () => {
    const game = { ...newGame(), looseTokens };

    expect(looseLabel(game, O)).toEqual({ text: "Objective 2", at: { x: 200, y: 0 } });
    expect(looseLabel(game, X)).toEqual({ text: "Blast", at: { x: -200, y: 0 } });
  });

  it("[loose.label#hover] is null with no token hovered or a token gone", () => {
    expect(looseLabel({ ...newGame(), looseTokens }, null)).toBeNull();
    expect(looseLabel(newGame(), O)).toBeNull();
  });
});
