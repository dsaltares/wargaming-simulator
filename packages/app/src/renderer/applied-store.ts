import type { Command } from "@wargaming/core/commands/command.ts";
import type { DiceReroll } from "@wargaming/core/commands/dice-reroll.ts";
import type { DiceRoll } from "@wargaming/core/commands/dice-roll.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { RerollRequest, RollRequest } from "@wargaming/core/shared/change-request.ts";
import type { ChangedEntities } from "#/logic/changed-entities.ts";
import type { OthersPreviews } from "#/logic/others-previews.ts";
import type { PlayersSave } from "#/logic/players-form.ts";
import type { ReadableStore } from "./view-store.ts";

export type CommandListener = (command: Command) => void;

/** What a roll asks for: new dice with their target, or a reroll of the latest roll. */
export type RollAsk = Pick<RollRequest, "dice" | "target"> | Pick<RerollRequest, "which">;

export type DiceCommand = DiceRoll | DiceReroll;

export type RolledListener = (command: DiceCommand) => void;

/** The game store as the view needs it: core's store, plus the commands it applies. */
export type AppliedStore = GameStore & {
  /** Calls `listener` with every command the store applies. Returns the unsubscribe function. */
  onApplied(listener: CommandListener): () => void;
  /**
   * Calls `listener` with what each of another player's steps changed, when it changed something;
   * never at a solo table. Returns the unsubscribe function.
   */
  onOthersChanged(listener: (changed: ChangedEntities) => void): () => void;
  /** The drags of the other tables, in the order they began; always none at a solo table. */
  othersPreviews: ReadableStore<OthersPreviews>;
  /** Whether the game can be changed now; always at a solo table. */
  canChange(): boolean;
  /**
   * Applies a save of the players; at a shared table nothing of it when the game's players are no
   * longer the ones shown, or when the server refuses its `players.set`.
   */
  savePlayers(save: PlayersSave): void;
  /**
   * Asks for a roll, calling `onRolled` with its drawn command once it is applied; nothing while
   * one's own roll is on its way.
   */
  roll(ask: RollAsk, onRolled?: RolledListener): void;
  /** Whether one's own roll is on its way; never at a solo table. Subscribers hear it change. */
  isRolling(): boolean;
};
