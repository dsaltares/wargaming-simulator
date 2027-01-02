import { drawRoll, type RandomSource } from "@wargaming/core/dice-draw.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Face } from "@wargaming/core/model/dice.ts";
import { type CurrentCard, cardNumber } from "#/logic/triumph/terrain-cards.ts";

// req: card.draw, online.disconnected
/** Rolls two D6 without a target, into the dice log, and gives their faces; null when the roll was refused. */
export function rollTwoD6(store: GameStore, random: RandomSource): [Face, Face] | null {
  const args = drawRoll(["d6", "d6"], null, random);
  const result = store.dispatch({ type: "dice.roll", args });
  const [a, b] = args.dice;
  if (a === undefined || b === undefined) {
    throw new Error("Two D6 were drawn as fewer dice");
  }
  return result.ok ? [a.face, b.face] : null;
}

// req: card.draw, online.disconnected
/** Draws a card with a roll of two D6; null when the roll was refused. */
export function drawCard(store: GameStore, random: RandomSource): CurrentCard | null {
  const faces = rollTwoD6(store, random);
  return faces === null ? null : { number: cardNumber(...faces), turned: false };
}
