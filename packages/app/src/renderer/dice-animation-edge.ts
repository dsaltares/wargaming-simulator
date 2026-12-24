import type { Command } from "@wargaming/core/commands/command.ts";
import { restPose } from "#/logic/dice-tray.ts";
import { TUMBLE_MS, tumblePose } from "#/logic/dice-tumble.ts";
import type { AppliedStore } from "./applied-store.ts";
import type { DicePoseSource } from "./dice-poses.ts";
import type { FrameEdge } from "./frame-loop.tsx";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const MS_PER_SECOND = 1000;

export function browserPrefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export type DiceAnimationOptions = {
  store: AppliedStore;
  /** Asks for another frame while dice tumble. */
  invalidate: () => void;
  /** Whether the player prefers reduced motion: dice then rest at once. */
  prefersReducedMotion: () => boolean;
};

export type DiceAnimation = FrameEdge & {
  /** Where die `i` of the latest roll is drawn now: tumbling or at rest. */
  pose: DicePoseSource;
  dispose(): void;
};

type Throw = { seed: number; indices: readonly number[] };

/** The dice a roll or reroll throws, and its seed; null for any other command. */
function throwOf(command: Command, store: AppliedStore): Throw | null {
  if (command.type === "dice.roll") {
    return { seed: command.args.seed, indices: command.args.dice.map((_, i) => i) };
  }
  if (command.type === "dice.reroll") {
    const indices = store.getState().rolls.at(-1)?.reroll?.indices ?? [];
    return { seed: command.args.seed, indices };
  }
  return null;
}

// req: dice.tumble
/**
 * Starts a clock for every die a `dice.roll` throws, and for the rerolled dice of a
 * `dice.reroll`; any other change to the game drops the clocks, so the dice rest at once.
 * `update(dt)` runs after the dice are posed, so a new tumble is first drawn at 0 ms.
 */
export function attachDiceAnimation(options: DiceAnimationOptions): DiceAnimation {
  const { store, invalidate, prefersReducedMotion } = options;
  const clocks = new Map<number, number>();
  let seed = 0;
  const unsubscribe = store.subscribe(() => clocks.clear());
  const unsubscribeApplied = store.onApplied((command) => {
    const thrown = throwOf(command, store);
    if (thrown === null || prefersReducedMotion()) {
      return;
    }
    seed = thrown.seed;
    for (const i of thrown.indices) {
      clocks.set(i, 0);
    }
    invalidate();
  });
  return {
    pose(index) {
      const { table, rolls } = store.getState();
      const die = rolls.at(-1)?.dice[index];
      if (die === undefined) {
        return undefined;
      }
      const rest = restPose(table, index, die);
      const ms = clocks.get(index);
      return ms === undefined ? rest : tumblePose(seed, index, rest, ms);
    },
    update(dt) {
      for (const [i, ms] of clocks) {
        if (ms >= TUMBLE_MS) {
          clocks.delete(i);
        } else {
          clocks.set(i, ms + dt * MS_PER_SECOND);
        }
      }
      if (clocks.size > 0) {
        invalidate();
      }
    },
    dispose() {
      unsubscribe();
      unsubscribeApplied();
    },
  };
}
