import type { Command } from "@wargaming/core/commands/command.ts";
import { drawReroll, drawRoll, type RandomSource } from "@wargaming/core/dice-draw.ts";
import { createGameStore, type GameStoreListener } from "@wargaming/core/game-store.ts";
import { startHistory } from "@wargaming/core/history.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type {
  AppliedStore,
  CommandListener,
  DiceCommand,
  RollAsk,
} from "#/renderer/applied-store.ts";
import { cryptoRandom } from "./random.ts";
import { noPreviews } from "./shared-previews.ts";

/** The app's game store: core's store, plus what the test bridge needs to watch and seed it. */
export type AppStore = AppliedStore & {
  /** Test-only: swaps in a whole game state, at step 0 of a fresh history, the way `setCamera` moves the view. */
  replace(state: GameState): void;
};

function addListener<T>(listeners: Set<{ call: T }>, call: T): () => void {
  const entry = { call };
  listeners.add(entry);
  return () => {
    listeners.delete(entry);
  };
}

// req: dice.draw
/** The dice command `ask` draws from `random`: what the Dice panel rolled before rolls were asked for. */
function drawnCommand(
  { rolls }: GameState,
  ask: RollAsk,
  random: RandomSource,
): DiceCommand | undefined {
  if ("which" in ask) {
    const latest = rolls.at(-1);
    return latest && { type: "dice.reroll", args: drawReroll(latest, ask.which, random) };
  }
  return { type: "dice.roll", args: drawRoll(ask.dice, ask.target, random) };
}

/** `random`: where rolls are drawn from; the browser's cryptographic source when omitted. */
export function createAppStore(
  initial: GameState,
  random: RandomSource = cryptoRandom(),
): AppStore {
  const game = createGameStore(initial);
  const changed = new Set<{ call: GameStoreListener }>();
  const applied = new Set<{ call: CommandListener }>();
  const notifyChanged = () => {
    for (const { call } of [...changed]) {
      call();
    }
  };
  const notifyIf = (moved: boolean) => {
    if (moved) {
      notifyChanged();
    }
    return moved;
  };
  const dispatch = (command: Command) => {
    const result = game.dispatch(command);
    if (result.ok) {
      notifyChanged();
      for (const { call } of [...applied]) {
        call(command);
      }
    }
    return result;
  };
  return {
    getState: () => game.getState(),
    dispatch,
    undo: () => notifyIf(game.undo()),
    redo: () => notifyIf(game.redo()),
    getHistory: () => game.getHistory(),
    markSaved() {
      game.markSaved();
      notifyChanged();
    },
    load(replayed) {
      game.load(replayed);
      notifyChanged();
    },
    subscribe: (listener) => addListener(changed, listener),
    replace(state) {
      game.load({ history: startHistory(state), states: [state] });
      notifyChanged();
    },
    onApplied: (listener) => addListener(applied, listener),
    // req: online.disconnected
    canChange: () => true,
    // req: online.interrupt
    onOthersChanged: () => () => undefined,
    // req: live.end
    othersPreviews: noPreviews(),
    // req: online.roll-wait
    roll(ask, onRolled) {
      const command = drawnCommand(game.getState(), ask, random);
      if (command !== undefined && dispatch(command).ok) {
        onRolled?.(command);
      }
    },
    isRolling: () => false,
    // req: player.dialog-save
    savePlayers({ players, imports }) {
      if (players !== null) {
        dispatch({ type: "players.set", args: players });
      }
      for (const command of imports) {
        dispatch(command);
      }
    },
  };
}
