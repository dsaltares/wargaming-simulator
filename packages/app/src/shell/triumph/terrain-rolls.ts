import type { Face } from "@wargaming/core/model/dice.ts";
import { type CurrentCard, cardNumber } from "#/logic/triumph/terrain-cards.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";

type Roller = Pick<AppliedStore, "roll">;

// req: card.draw, online.disconnected, online.dialog-rolls
/**
 * Rolls two D6 without a target, into the dice log, and gives their faces once this roll arrives;
 * nothing when it is refused.
 */
export function rollTwoD6(store: Roller, onRolled: (faces: [Face, Face]) => void): void {
  store.roll({ dice: ["d6", "d6"], target: null }, (command) => {
    const [a, b] = command.type === "dice.roll" ? command.args.dice : [];
    if (a === undefined || b === undefined) {
      throw new Error("A roll of two D6 arrived as something else");
    }
    onRolled([a.face, b.face]);
  });
}

// req: card.draw, online.disconnected, online.dialog-rolls
/** Draws a card with a roll of two D6, giving it once the roll arrives; nothing when it is refused. */
export function drawCard(store: Roller, onDrawn: (card: CurrentCard) => void): void {
  rollTwoD6(store, (faces) => onDrawn({ number: cardNumber(...faces), turned: false }));
}

// req: card.draw, online.dialog-rolls
/** The "Terrain card" dialog's draw: the card becomes the current one when it arrives, even with the dialog closed. */
export function drawCurrentCard(store: Roller, cards: Pick<TerrainCardStore, "setCard">): void {
  drawCard(store, cards.setCard);
}

/** Callbacks that do nothing once `cancel` was called: a dialog's, after it closed. */
export type UntilCancelled = {
  wrap<T extends unknown[]>(call: (...args: T) => void): (...args: T) => void;
  cancel(): void;
};

// req: online.dialog-rolls
export function untilCancelled(): UntilCancelled {
  let cancelled = false;
  return {
    wrap:
      (call) =>
      (...args) => {
        if (!cancelled) {
          call(...args);
        }
      },
    cancel: () => {
      cancelled = true;
    },
  };
}
