import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { ChangeId } from "@wargaming/core/shared/change.ts";
import { type ChangeRequest, changeOf } from "@wargaming/core/shared/change-request.ts";
import {
  applyChange,
  type SharedHistory,
  sharedState,
  startSharedHistory,
} from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import {
  type Answer,
  changesToSend,
  loadWholeGame,
  makeChange,
  openSharedGame,
  type Rolled,
  receiveAnswer,
  receiveStep,
  type SharedGame,
  type SharedUpdate,
  type WholeGame,
} from "#/logic/shared-game.ts";

/**
 * A server that draws dice with `changeOf` and `random`, orders changes with `applyChange`, and
 * answers a resent one as it did before.
 */
export type SimulatedServer = {
  history: SharedHistory;
  log: Step[];
  answers: Map<ChangeId, Answer>;
  random: RandomSource;
};

/** A source that gives `values` in turn, over and over. */
export function fixedSource(...values: number[]): RandomSource {
  let next = 0;
  return () => values[next++ % values.length] ?? 0;
}

export function simulatedServer(base: GameState, random = fixedSource(0)): SimulatedServer {
  return { history: startSharedHistory(base), log: [], answers: new Map(), random };
}

export function serverReceives(
  server: SimulatedServer,
  request: ChangeRequest,
  by: string,
): Answer {
  const earlier = server.answers.get(request.id);
  if (earlier !== undefined) {
    return earlier;
  }
  const drawn = changeOf(sharedState(server.history), request, server.random);
  if (!drawn.ok) {
    return { accepted: false, refusal: drawn.refusal };
  }
  const change = drawn.change;
  const result = applyChange(server.history, change);
  if (!result.ok) {
    return { accepted: false, refusal: result.refusal };
  }
  server.history = result.history;
  const step = {
    seq: result.history.seq,
    change,
    by,
    hash: hashState(sharedState(result.history)),
  };
  server.log.push(step);
  const drewDice = request.type === "roll" || request.type === "reroll";
  const answer: Answer =
    drewDice && change.type === "command"
      ? { accepted: true, seq: step.seq, command: change.command }
      : { accepted: true, seq: step.seq };
  server.answers.set(change.id, answer);
  return answer;
}

export function wholeGameOf({ history }: SimulatedServer): WholeGame {
  const { base, entries, step, seq } = history;
  return { base, entries, step, seq, hash: hashState(sharedState(history)) };
}

/** A player's table: their shared game, and every message and own roll it gave. */
export type Table = { username: string; game: SharedGame; messages: string[]; rolled: Rolled[] };

export function openTable(server: SimulatedServer, username: string): Table {
  return { username, game: openSharedGame(wholeGameOf(server)), messages: [], rolled: [] };
}

export function tableMakes(table: Table, change: ChangeRequest | undefined): void {
  if (change === undefined) {
    throw new Error("expected a change to make");
  }
  const made = makeChange(table.game, change);
  if (!made.ok) {
    throw new Error(`expected the change to show, got ${made.refusal}`);
  }
  table.game = made.game;
}

function take(table: Table, { game, messages, rolled }: SharedUpdate): void {
  table.game = game;
  table.messages.push(...messages);
  if (rolled !== undefined) {
    table.rolled.push(rolled);
  }
}

/** Sends every change the server hasn't numbered, and takes its answers. */
export function tableSends(table: Table, server: SimulatedServer): void {
  for (const change of changesToSend(table.game)) {
    take(
      table,
      receiveAnswer(table.game, change.id, serverReceives(server, change, table.username)),
    );
  }
}

/** Delivers the steps after the last one the table has. */
export function tableHears(table: Table, server: SimulatedServer): void {
  for (const step of server.log.slice(table.game.confirmed.seq)) {
    take(table, receiveStep(table.game, step));
  }
}

/** Loads the whole game, as after a reconnect. */
export function tableLoads(table: Table, server: SimulatedServer): void {
  take(table, loadWholeGame(table.game, wholeGameOf(server)));
}
