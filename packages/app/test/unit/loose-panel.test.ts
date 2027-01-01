import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import {
  addLooseArgs,
  nextObjectiveNumber,
  numberRow,
  objectiveNumbers,
  selectedLooseToken,
} from "#/logic/loose-panel.ts";
import { reduceSelection } from "#/logic/selection.ts";

const objective = (id: string, number?: number): LooseToken =>
  number === undefined
    ? { id, kind: "objective", position: { x: 0, y: 0 } }
    : { id, kind: "objective", position: { x: 0, y: 0 }, number };

function newGameWith(...looseTokens: LooseToken[]): GameState {
  return looseTokens.length === 0 ? createNewGame() : { ...createNewGame(), looseTokens };
}

describe("the On the table section's logic", () => {
  const game = createNewGame();

  it("[loose.panel-add#objective] a new objective at (300.4, 199.6) is at (300, 200) with number 1; a blast has none", () => {
    expect(addLooseArgs("objective", { x: 300.4, y: 199.6 }, "N", game)).toEqual({
      token: { id: "N", kind: "objective", position: { x: 300, y: 200 }, number: 1 },
    });
    expect(addLooseArgs("blast", { x: 300.4, y: 199.6 }, "B", game)).toEqual({
      token: { id: "B", kind: "blast", position: { x: 300, y: 200 } },
    });
  });

  it("[loose.panel-add#next-number] objectives 1 and 3, an unnumbered one and marker 2 leave 2 free", () => {
    const withTokens = newGameWith(objective("A", 1), objective("B", 3), objective("C"), {
      id: "M",
      kind: "marker",
      position: { x: 0, y: 0 },
      number: 2,
    });
    expect(nextObjectiveNumber(objectiveNumbers(withTokens))).toBe(2);
    expect(addLooseArgs("objective", { x: 0, y: 0 }, "N", withTokens).token.number).toBe(2);
  });

  it("every number from 1 to 99 taken leaves none, and the objective is added unnumbered", () => {
    const full = newGameWith(
      ...Array.from({ length: 99 }, (_, i) => objective(`O${i + 1}`, i + 1)),
    );
    expect(nextObjectiveNumber(objectiveNumbers(full))).toBeUndefined();
    expect(addLooseArgs("objective", { x: 0, y: 0 }, "N", full).token).not.toHaveProperty("number");
  });

  it("[loose.panel-add#off-table] a focus at (-1100, 0) puts the marker at (-914, 0)", () => {
    expect(addLooseArgs("marker", { x: -1100, y: 0 }, "M", game).token.position).toEqual({
      x: -914,
      y: 0,
    });
  });

  it("[loose.panel-add#objective] the added token becomes the only one selected", () => {
    expect(
      reduceSelection({ kind: "units", ids: ["U"] }, { type: "addedLoose", looseId: "N" }),
    ).toEqual({ kind: "loose", ids: ["N"] });
  });

  it("[loose.panel-number#raise-lower] the row lowers and raises by one, Lower disabled with no number", () => {
    expect(numberRow(objective("O", 2))).toEqual({
      number: 2,
      lowerNumber: 1,
      raiseNumber: 3,
      canLower: true,
      canRaise: true,
    });
    expect(numberRow(objective("O"))).toMatchObject({
      number: undefined,
      raiseNumber: 1,
      canLower: false,
    });
    expect(numberRow(objective("O", 99))).toMatchObject({ lowerNumber: 98, canRaise: false });
  });

  it("[loose.panel-number#two] the row needs exactly one selected token", () => {
    const withTokens = newGameWith(objective("O", 1), objective("X"));
    expect(selectedLooseToken({ kind: "loose", ids: ["O"] }, withTokens)).toEqual(
      objective("O", 1),
    );
    expect(selectedLooseToken({ kind: "loose", ids: ["O", "X"] }, withTokens)).toBeNull();
    expect(selectedLooseToken({ kind: "units", ids: ["O"] }, withTokens)).toBeNull();
  });
});
