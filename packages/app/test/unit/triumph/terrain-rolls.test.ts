import type { Face } from "@wargaming/core/model/dice.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { newGameFor } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import type { CurrentCard } from "#/logic/triumph/terrain-cards.ts";
import { createAppStore } from "#/shell/app-store.ts";
import { drawCard, rollTwoD6, untilCancelled } from "#/shell/triumph/terrain-rolls.ts";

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
    const store = createAppStore(
      newGameFor("triumph", counter()),
      scripted([1, 1], [2, 5], [6, 6]),
    );
    const cards: CurrentCard[] = [];
    for (let draw = 0; draw < 3; draw++) {
      drawCard(store, (card) => cards.push(card));
    }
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
  it("applies one dice.roll of two D6 and gives its faces at once at a solo table", () => {
    const store = createAppStore(newGameFor("triumph", counter()), scripted([3, 4]));
    const rolled: [Face, Face][] = [];
    rollTwoD6(store, (faces) => rolled.push(faces));
    expect(rolled).toEqual([[3, 4]]);
    expect(store.getState().rolls.map((roll) => roll.dice.map((die) => die.kind))).toEqual([
      ["d6", "d6"],
    ]);
  });
});

describe("untilCancelled", () => {
  it("calls what it wraps until cancelled, and then never", () => {
    const calls: number[] = [];
    const guard = untilCancelled();
    const call = guard.wrap((value: number) => calls.push(value));
    call(1);
    guard.cancel();
    call(2);
    expect(calls).toEqual([1]);
  });
});
