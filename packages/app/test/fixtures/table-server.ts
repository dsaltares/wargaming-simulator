import type { GameResult } from "@wargaming/core/model/game-result.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { ChangeRequest } from "@wargaming/core/shared/change-request.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import type { WholeGame } from "#/logic/shared-game.ts";
import type {
  FollowListener,
  SendAnswer,
  TableConnection,
  TableEvent,
  TablePlayer,
} from "#/logic/table-connection.ts";
import type { Timers } from "#/shell/shared-store.ts";
import {
  type SimulatedServer,
  serverReceives,
  simulatedServer,
  wholeGameOf,
} from "./shared-server.ts";

/** A clock that only moves when a test says so. */
export type FakeClock = Timers & {
  advance: (ms: number) => void;
  /** How many timers are waiting. */
  waiting: () => number;
};

export function fakeClock(): FakeClock {
  let now = 0;
  let timers: { at: number; run: () => void }[] = [];
  return {
    after(ms, run) {
      const timer = { at: now + ms, run };
      timers.push(timer);
      return () => {
        timers = timers.filter((other) => other !== timer);
      };
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = timers.filter(({ at }) => at <= end).sort((a, b) => a.at - b.at)[0];
        if (due === undefined) {
          break;
        }
        timers = timers.filter((other) => other !== due);
        now = due.at;
        due.run();
      }
      now = end;
    },
    waiting: () => timers.length,
  };
}

/** Lets the promises that are already settled run their callbacks. */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn++) {
    await Promise.resolve();
  }
}

type Follower = {
  listener: FollowListener;
  live: boolean;
  username: string;
  connection: FakeConnection;
};

/** One browser's connection to a `TableServer`, and what a test does to it. */
export type FakeConnection = TableConnection & {
  /** The `lastSeq` of each follow, in order. */
  follows: (number | undefined)[];
  /** The changes of each send, in order. */
  sends: ChangeRequest[][];
  closed: boolean;
  /** Cuts the connection: its follow ends and a send in flight fails, whether or not it was applied. */
  drop: () => void;
  /** Whether a follow finds the server; the next follow after it comes back succeeds. */
  reachable: boolean;
  /** Whether the next send is applied and then cut off before its answer arrives. */
  dropAfterApplying: boolean;
  /** The next whole game this connection is sent, instead of the server's. */
  wholeGameOverride?: WholeGame;
  /** Whether live steps wait, so that answers arrive before them, until `releaseSteps`. */
  holdingSteps: boolean;
  heldSteps: Step[];
  /** Stops holding steps, and delivers the ones held. */
  releaseSteps: () => void;
};

/** A server that answers after `answerDelay` ms of the fake clock and sends each step to every follower. */
export type TableServer = {
  server: SimulatedServer;
  clock: FakeClock;
  answerDelay: number;
  /** Every change received, resends included. */
  received: ChangeRequest[];
  /** The game's usernames, in the order they joined; the players are sent, as the server does, only when set. */
  players?: readonly string[];
  /** The game's result, sent at each follow's start once set, and refusing every new change while not null. */
  result?: GameResult | null;
  connect: (username: string) => FakeConnection;
  /** Sets the result, as `by` finishing or reopening the game, and tells every follower. */
  changeResult: (result: GameResult | null, by: string | null) => void;
};

/** `clock`: browser tests pass one that runs by itself. */
export function tableServer(base: GameState, clock: FakeClock = fakeClock()): TableServer {
  const table: TableServer = {
    server: simulatedServer(base),
    clock,
    answerDelay: 0,
    received: [],
    connect: (username) => fakeConnection(table, followers, username),
    changeResult(result, by) {
      table.result = result;
      for (const { listener, live } of [...followers]) {
        if (live) {
          listener.event({ type: "result", result, by });
        }
      }
    },
  };
  const followers = new Set<Follower>();
  return table;
}

function fakeConnection(
  table: TableServer,
  followers: Set<Follower>,
  username: string,
): FakeConnection {
  let current: Follower | undefined;
  let failSend: (() => void) | undefined;
  const connection: FakeConnection = {
    follows: [],
    sends: [],
    closed: false,
    reachable: true,
    dropAfterApplying: false,
    holdingSteps: false,
    heldSteps: [],
    releaseSteps() {
      connection.holdingSteps = false;
      for (const step of connection.heldSteps.splice(0)) {
        if (current?.live) {
          current.listener.event({ type: "step", step, missed: false });
        }
      }
    },
    follow(lastSeq, listener) {
      connection.follows.push(lastSeq);
      const follower: Follower = { listener, live: true, username, connection };
      current = follower;
      table.clock.after(0, () => startFollow(table, { connection, follower, followers }, lastSeq));
      return () => {
        follower.live = false;
        if (followers.delete(follower)) {
          announce(table, followers);
        }
      };
    },
    send(changes) {
      connection.sends.push([...changes]);
      return new Promise<readonly SendAnswer[]>((resolve, reject) => {
        failSend = () => reject(new Error("The connection dropped"));
        table.clock.after(table.answerDelay, () => {
          const fail = failSend;
          failSend = undefined;
          if (fail === undefined) {
            return;
          }
          if (connection.dropAfterApplying) {
            connection.dropAfterApplying = false;
            connection.drop();
            receiveAll(table, followers, { changes, username });
            fail();
            return;
          }
          resolve(receiveAll(table, followers, { changes, username }));
        });
      });
    },
    close() {
      connection.closed = true;
      connection.drop();
    },
    drop() {
      failSend?.();
      failSend = undefined;
      if (current?.live) {
        current.live = false;
        followers.delete(current);
        current.listener.ended();
        announce(table, followers);
      }
    },
  };
  return connection;
}

function startFollow(
  table: TableServer,
  {
    connection,
    follower,
    followers,
  }: { connection: FakeConnection; follower: Follower; followers: Set<Follower> },
  lastSeq: number | undefined,
): void {
  if (!follower.live) {
    return;
  }
  if (!connection.reachable) {
    follower.live = false;
    follower.listener.ended();
    return;
  }
  followers.add(follower);
  follower.listener.started();
  for (const event of catchUp(table, connection, lastSeq)) {
    follower.listener.event(event);
  }
  if (table.result !== undefined) {
    follower.listener.event({ type: "result", result: table.result, by: null });
  }
  announce(table, followers, follower);
}

const lastPresence = new WeakMap<TableServer, string>();

/** Sends the players to every follower when they changed since last sent, or else only to `newcomer`. */
function announce(table: TableServer, followers: Set<Follower>, newcomer?: Follower): void {
  if (table.players === undefined) {
    return;
  }
  const following = new Set([...followers].map(({ username }) => username));
  const players: TablePlayer[] = table.players.map((username) => ({
    username,
    connected: following.has(username),
  }));
  const text = players.map(({ username, connected }) => `${connected} ${username}`).join("\n");
  const changed = text !== lastPresence.get(table);
  lastPresence.set(table, text);
  for (const follower of changed ? [...followers] : [newcomer]) {
    if (follower?.live) {
      follower.listener.event({ type: "players", players });
    }
  }
}

function catchUp(
  { server }: TableServer,
  connection: FakeConnection,
  lastSeq: number | undefined,
): TableEvent[] {
  if (lastSeq === undefined || lastSeq > server.history.seq) {
    const whole = connection.wholeGameOverride ?? wholeGameOf(server);
    connection.wholeGameOverride = undefined;
    return [{ type: "game", ...whole }];
  }
  return server.log.slice(lastSeq).map((step) => ({ type: "step", step, missed: true }));
}

function receiveAll(
  table: TableServer,
  followers: Set<Follower>,
  { changes, username }: { changes: readonly ChangeRequest[]; username: string },
): SendAnswer[] {
  return changes.map((change) => {
    table.received.push(change);
    if (table.result && !table.server.answers.has(change.id)) {
      return { type: "refused", refusal: "finished" };
    }
    const before = table.server.log.length;
    const answer = serverReceives(table.server, change, username);
    for (const step of table.server.log.slice(before)) {
      broadcast(followers, step);
    }
    if (!answer.accepted) {
      return { type: "refused", refusal: answer.refusal };
    }
    const { seq, command } = answer;
    return command === undefined ? { type: "accepted", seq } : { type: "accepted", seq, command };
  });
}

function broadcast(followers: Set<Follower>, step: Step): void {
  for (const { listener, live, connection } of [...followers]) {
    if (live && connection.holdingSteps) {
      connection.heldSteps.push(step);
    } else if (live) {
      listener.event({ type: "step", step, missed: false });
    }
  }
}
