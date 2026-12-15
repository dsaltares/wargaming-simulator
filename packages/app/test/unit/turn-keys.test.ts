import type { GameState } from "@wargaming/core/model/game-state.ts";
import { describe, expect, it } from "vitest";
import { turnForKey } from "../../src/logic/turn-keys.ts";

/** A game with one 25 × 25 mm rect stand per `[id, facing]` pair. */
function gameFacing(...facings: [string, number][]): GameState {
  return {
    table: { width: 1829, depth: 1219 },
    stands: facings.map(([id, facing], i) => ({
      id,
      base: { shape: "rect", width: 25, depth: 25 },
      position: { x: i * 100, y: 0 },
      facing,
    })),
  } as GameState;
}

const facingAfter = (code: string, shift: boolean, facing: number) =>
  turnForKey({ code, shift }, ["A"], gameFacing(["A", facing]))?.args.facing;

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

  it("[rotate.keys#several] nothing with several or no stands selected", () => {
    const game = gameFacing(["A", 0], ["B", 0]);
    expect(turnForKey({ code: "KeyE", shift: false }, ["A", "B"], game)).toBeNull();
    expect(turnForKey({ code: "KeyE", shift: false }, [], game)).toBeNull();
  });

  it("[rotate.keys#azerty] keys are read by physical position, not character", () => {
    const game = gameFacing(["A", 0]);
    expect(turnForKey({ code: "KeyA", shift: false }, ["A"], game)).toBeNull();
    expect(turnForKey({ code: "KeyQ", shift: false }, ["A"], game)?.args).toEqual({
      standId: "A",
      facing: 3450,
    });
  });
});
