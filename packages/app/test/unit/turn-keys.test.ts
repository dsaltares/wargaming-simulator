import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  unitId,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { type Selection, turnTarget } from "#/logic/selection.ts";
import { turnForKey } from "#/logic/turn-keys.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;

/** A game with one 25 × 25 mm rect stand per `[id, facing]` pair, each alone in its unit. */
function gameFacing(...facings: [string, number][]): GameState {
  return tableWith(...facings.map(([id, facing], i) => standAt(id, SQUARE_25, i * 100, 0, facing)));
}

function units(...ids: string[]): Selection {
  return { kind: "units", ids };
}

function press(code: string, selection: Selection, game: GameState, shift = false) {
  return turnForKey({ code, shift }, turnTarget(selection, game), game);
}

const facingAfter = (code: string, shift: boolean, facing: number) => {
  const command = press(code, units(unitId(0)), gameFacing(["A", facing]), shift);
  return command?.type === "unit.rotate" ? command.args.facing : undefined;
};

describe("turnForKey", () => {
  it("[rotate.keys#steps] E turns 150 clockwise, Q 150 back, wrapping past 0", () => {
    expect(facingAfter("KeyE", false, 0)).toBe(150);
    expect(facingAfter("KeyQ", false, 150)).toBe(0);
    expect(facingAfter("KeyQ", false, 0)).toBe(3450);
    expect(facingAfter("KeyE", false, 3500)).toBe(50);
  });

  it("[rotate.keys#steps] Shift turns by 10", () => {
    expect(facingAfter("KeyE", true, 3450)).toBe(3460);
    expect(facingAfter("KeyQ", true, 5)).toBe(3595);
  });

  it("[rotate.keys#several] nothing with units facing different ways, several stands or none", () => {
    const game = gameFacing(["A", 0], ["B", 900]);

    expect(press("KeyE", units(unitId(0), unitId(1)), game)).toBeNull();
    expect(press("KeyE", { kind: "stands", ids: ["A", "B"] }, game)).toBeNull();
    expect(press("KeyE", units(), game)).toBeNull();
  });

  it("[rotate.keys#azerty] keys are read by physical position, not character", () => {
    const game = gameFacing(["A", 0]);

    expect(press("KeyA", units(unitId(0)), game)).toBeNull();
    expect(press("KeyQ", units(unitId(0)), game)).toEqual({
      type: "unit.rotate",
      args: { unitId: unitId(0), facing: 3450 },
    });
  });

  it("[rotate.keys#regiment] E turns the whole regiment with one unit.rotate", () => {
    const game = regimentOfSeven();
    const command = press("KeyE", units(REGIMENT_UNIT_ID), game);
    const result = command === null ? null : applyCommand(game, command);

    expect(command).toEqual({
      type: "unit.rotate",
      args: { unitId: REGIMENT_UNIT_ID, facing: 150 },
    });
    expect(result?.ok && result.state.stands.map(({ facing }) => facing)).toEqual(
      REGIMENT_STAND_IDS.map(() => 150),
    );
  });

  it("[rotate.keys#regiment-stand] nothing for one stand of a regiment", () => {
    const S5 = REGIMENT_STAND_IDS[4] ?? "";

    expect(press("KeyE", { kind: "stands", ids: [S5] }, regimentOfSeven())).toBeNull();
  });

  it("[rotate.keys] a stand alone in its unit turns with stand.rotate", () => {
    const game = gameFacing(["A", 0]);

    expect(press("KeyE", { kind: "stands", ids: ["A"] }, game)).toEqual({
      type: "stand.rotate",
      args: { standId: "A", facing: 150 },
    });
  });

  it("[rotate.block-keys#line] E and Shift+Q turn units facing the same way with units.turn", () => {
    const game = gameFacing(["A", 0], ["B", 0]);
    const both = units(unitId(0), unitId(1));
    const unitIds = [unitId(0), unitId(1)];
    const e = press("KeyE", both, game);
    const turned = e === null ? undefined : applyCommand(game, e);
    const afterE = turned?.ok ? turned.state : game;
    const shiftQ = press("KeyQ", both, afterE, true);
    const result = shiftQ === null ? undefined : applyCommand(afterE, shiftQ);

    expect(e).toEqual({ type: "units.turn", args: { unitIds, turn: 150 } });
    expect(afterE.stands.map(({ facing }) => facing)).toEqual([150, 150]);
    expect(shiftQ).toEqual({ type: "units.turn", args: { unitIds, turn: -10 } });
    expect(result?.ok && result.state.stands.map(({ facing }) => facing)).toEqual([140, 140]);
  });
});
