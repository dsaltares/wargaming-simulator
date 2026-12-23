import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Face } from "@wargaming/core/model/dice.ts";
import { drawRoll, type RandomSource } from "#/logic/dice-draw.ts";
import { type CurrentCard, cardNumber } from "#/logic/triumph/terrain-cards.ts";

// req: card.draw
/** Rolls two D6 without a target, into the dice log, and gives their faces. */
export function rollTwoD6(store: GameStore, random: RandomSource): [Face, Face] {
  const args = drawRoll(["d6", "d6"], null, random);
  const result = store.dispatch({ type: "dice.roll", args });
  const [a, b] = args.dice;
  if (!result.ok || a === undefined || b === undefined) {
    throw new Error("The two D6 could not be rolled");
  }
  return [a.face, b.face];
}

// req: card.draw
export function drawCard(store: GameStore, random: RandomSource): CurrentCard {
  const [a, b] = rollTwoD6(store, random);
  return { number: cardNumber(a, b), turned: false };
}
