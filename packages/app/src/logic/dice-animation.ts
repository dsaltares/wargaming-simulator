import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { isSameLatestRoll, latestRoll, throwOf } from "./dice-throw.ts";
import { type DiePose, restPose } from "./dice-tray.ts";
import { TUMBLE_MS, tumblePose } from "./dice-tumble.ts";

const MS_PER_SECOND = 1000;

/** What the dice follow of the game store: its changes and the commands it applies. */
export type DiceStore = {
  getState(): GameState;
  subscribe(listener: () => void): () => void;
  onApplied(listener: (command: Command) => void): () => void;
};

export type DiceAnimationOptions = {
  store: DiceStore;
  /** Asks for another frame while dice tumble. */
  invalidate: () => void;
  /** Whether the player prefers reduced motion: dice then rest at once. */
  prefersReducedMotion: () => boolean;
};

export type DiceAnimation = {
  /** Where die `i` of the latest roll is drawn now: tumbling or at rest. */
  pose(index: number): DiePose | undefined;
  /** Moves the tumbles on by `dt` seconds. */
  update(dt: number): void;
  dispose(): void;
};

type Tumble = { clocks: Map<number, number>; seed: number; landsOn: ReturnType<typeof latestRoll> };

function onChange(tumble: Tumble, state: GameState): void {
  const shown = latestRoll(state);
  if (!isSameLatestRoll(shown, tumble.landsOn)) {
    tumble.clocks.clear();
  }
  tumble.landsOn = shown;
}

function onApplied(tumble: Tumble, command: Command, options: DiceAnimationOptions): void {
  const state = options.store.getState();
  const thrown = throwOf(command, state);
  if (thrown === null) {
    return;
  }
  tumble.clocks.clear();
  tumble.landsOn = latestRoll(state);
  if (options.prefersReducedMotion()) {
    return;
  }
  tumble.seed = thrown.seed;
  for (const i of thrown.indices) {
    tumble.clocks.set(i, 0);
  }
  options.invalidate();
}

function advance({ clocks }: Tumble, dt: number): void {
  for (const [i, ms] of clocks) {
    if (ms >= TUMBLE_MS) {
      clocks.delete(i);
    } else {
      clocks.set(i, ms + dt * MS_PER_SECOND);
    }
  }
}

// req: dice.tumble
// req: online.dice
/**
 * Starts a clock for every die a `dice.roll` throws, and for the rerolled dice of a
 * `dice.reroll`; a change to the game that replaces the roll they land on drops the clocks, so
 * the dice rest at once. `update(dt)` runs after the dice are posed, so a new tumble is first
 * drawn at 0 ms.
 */
export function animateDice(options: DiceAnimationOptions): DiceAnimation {
  const { store, invalidate } = options;
  const tumble: Tumble = { clocks: new Map(), seed: 0, landsOn: latestRoll(store.getState()) };
  const unsubscribe = store.subscribe(() => onChange(tumble, store.getState()));
  const unsubscribeApplied = store.onApplied((command) => onApplied(tumble, command, options));
  return {
    pose(index) {
      const { table, rolls } = store.getState();
      const die = rolls.at(-1)?.dice[index];
      if (die === undefined) {
        return undefined;
      }
      const rest = restPose(table, index, die);
      const ms = tumble.clocks.get(index);
      return ms === undefined ? rest : tumblePose(tumble.seed, index, rest, ms);
    },
    update(dt) {
      advance(tumble, dt);
      if (tumble.clocks.size > 0) {
        invalidate();
      }
    },
    dispose() {
      unsubscribe();
      unsubscribeApplied();
    },
  };
}
