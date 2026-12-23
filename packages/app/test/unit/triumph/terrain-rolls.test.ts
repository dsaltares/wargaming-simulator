import { createGameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { drawCard, rollTwoD6 } from "#/shell/triumph/terrain-rolls.ts";

function counter(): () => EntityId {
  let next = 0;
  return () => `id${String(next++).padStart(19, "0")}`;
}

/** A random source whose draws give the faces in order, each roll followed by its seed. */
function scripted(...faces: [number, number][]): () => number {
  const queue = faces.flatMap(([a, b]) => [a - 1, b - 1, 7]);
  return () => {
    const value = queue.shift();
    if (value === undefined) {
      throw new Error("The random source ran out");
    }
    return value;
  };
}

describe("drawCard", () => {
  it("[card.draw#number] draws cards 1, 11 and 36 from 1 and 1, 2 and 5, and 6 and 6", () => {
    const store = createGameStore(newGameFor(PACKS.triumph, counter()));
    const random = scripted([1, 1], [2, 5], [6, 6]);
    const cards = [drawCard(store, random), drawCard(store, random), drawCard(store, random)];
    expect(cards).toEqual([
      { number: 1, turned: false },
      { number: 11, turned: false },
      { number: 36, turned: false },
    ]);
    const rolls = store.getState().rolls;
    expect(rolls).toHaveLength(3);
    expect(rolls.map((roll) => roll.dice.map((die) => die.face))).toEqual([
      [1, 1],
      [2, 5],
      [6, 6],
    ]);
    expect(rolls.every((roll) => roll.target === null)).toBe(true);
  });
});

describe("rollTwoD6", () => {
  it("applies one dice.roll of two D6 and gives its faces", () => {
    const store = createGameStore(newGameFor(PACKS.triumph, counter()));
    expect(rollTwoD6(store, scripted([3, 4]))).toEqual([3, 4]);
    expect(store.getState().rolls.map((roll) => roll.dice.map((die) => die.kind))).toEqual([
      ["d6", "d6"],
    ]);
  });
});
