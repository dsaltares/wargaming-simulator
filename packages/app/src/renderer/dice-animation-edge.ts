import {
  animateDice,
  type DiceAnimation,
  type DiceAnimationOptions,
} from "#/logic/dice-animation.ts";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function browserPrefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export type { DiceAnimation };

// req: dice.tumble
/** The dice's tumbles as an edge of the frame loop; see `animateDice`. */
export function attachDiceAnimation(options: DiceAnimationOptions): DiceAnimation {
  return animateDice(options);
}
