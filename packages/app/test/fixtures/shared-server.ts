import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Change, ChangeId } from "@wargaming/core/shared/change.ts";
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
  makeChange,
  openSharedGame,
  receiveAnswer,
  receiveStep,
  type SharedGame,
  type SharedUpdate,
  type WholeGame,
} from "#/logic/shared-game.ts";

/** A server that orders changes with `applyChange` and answers a resent one as it did before. */
export type SimulatedServer = {
  history: SharedHistory;
  log: Step[];
  answers: Map<ChangeId, Answer>;
};

export function simulatedServer(base: GameState): SimulatedServer {
  return { history: startSharedHistory(base), log: [], answers: new Map() };
}

export function serverReceives(server: SimulatedServer, change: Change, by: string): Answer {
  const earlier = server.answers.get(change.id);
  if (earlier !== undefined) {
    return earlier;
  }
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
  const answer: Answer = { accepted: true, seq: step.seq };
  server.answers.set(change.id, answer);
  return answer;
}

export function wholeGameOf({ history }: SimulatedServer): WholeGame {
  const { base, entries, step, seq } = history;
  return { base, entries, step, seq, hash: hashState(sharedState(history)) };
}

/** A player's table: their shared game and every message it gave. */
export type Table = { username: string; game: SharedGame; messages: string[] };

export function openTable(server: SimulatedServer, username: string): Table {
  return { username, game: openSharedGame(wholeGameOf(server)), messages: [] };
}

export function tableMakes(table: Table, change: Change | undefined): void {
  if (change === undefined) {
    throw new Error("expected a change to make");
  }
  const made = makeChange(table.game, change);
  if (!made.ok) {
    throw new Error(`expected the change to show, got ${made.refusal}`);
  }
  table.game = made.game;
}

function take(table: Table, { game, messages }: SharedUpdate): void {
  table.game = game;
  table.messages.push(...messages);
}

/** Sends every change the server hasn't numbered, and takes its answers. */
export function tableSends(table: Table, server: SimulatedServer): void {
  const unanswered = table.game.pending.filter(({ seq }) => seq === undefined);
  for (const { change } of unanswered) {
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
