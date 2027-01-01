import type { Change } from "@wargaming/core/shared/change.ts";
import {
  applyChange,
  type Refusal,
  type SharedHistory,
  sharedState,
} from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { errorMessage } from "#/error-message.ts";
import type { TableStore } from "./table-store.ts";

export type StepListener = (step: Step) => void;

/** `no-access`: there is no such game, or the user isn't one of its players with a username. */
export type SendAnswer =
  { type: "accepted"; seq: number } | { type: "refused"; refusal: Refusal | "no-access" };

/** `missed`: the steps after the `after` given to `follow`, or null if the table can't go on from it. */
export type FollowAnswer =
  | { ok: true; history: SharedHistory; missed: Step[] | null; stop: () => void }
  | { ok: false; refusal: "no-access" };

export type LiveGames = {
  /** Listens to the game's steps, from the history it returns on, until `stop`. */
  follow: (
    gameId: string,
    userId: string,
    listener: StepListener,
    after?: number,
  ) => Promise<FollowAnswer>;
  send: (gameId: string, userId: string, change: Change) => Promise<SendAnswer>;
  /** Whether the game is in memory. */
  isLoaded: (gameId: string) => boolean;
};

export type LiveGamesOptions = {
  store: TableStore;
  logError: (message: string) => void;
};

type LiveGame = {
  history: SharedHistory | null;
  listeners: Set<StepListener>;
  queue: Promise<void>;
  waiting: number;
};

const NO_ACCESS = "no-access";

// req: online.order
/** The open games, each loaded for its first listener and dropped after its last, with its changes in one queue. */
export function createLiveGames({ store, logError }: LiveGamesOptions): LiveGames {
  const games = new Map<string, LiveGame>();

  const dropIfIdle = (gameId: string, game: LiveGame) => {
    if (game.waiting === 0 && game.listeners.size === 0 && games.get(gameId) === game) {
      games.delete(gameId);
    }
  };

  // req: online.order
  const inQueue = <T>(gameId: string, task: (game: LiveGame) => Promise<T>): Promise<T> => {
    const game = games.get(gameId) ?? newLiveGame();
    games.set(gameId, game);
    game.waiting += 1;
    const done = game.queue.then(() => task(game));
    game.queue = done.then(ignore, ignore);
    return done.finally(() => {
      game.waiting -= 1;
      dropIfIdle(gameId, game);
    });
  };

  // req: online.start
  // req: online.persist
  const loaded = async (gameId: string, game: LiveGame): Promise<SharedHistory> => {
    if (game.history !== null) {
      return game.history;
    }
    try {
      const history = await store.openTable(gameId);
      if (history === null) {
        throw new Error("There is no such game");
      }
      game.history = history;
      return history;
    } catch (error) {
      logError(`The table of game ${gameId} can't be opened: ${errorMessage(error)}`);
      throw error;
    }
  };

  // req: online.once
  // req: online.persist
  // req: online.access
  const apply = async (game: LiveGame, gameId: string, userId: string, change: Change) => {
    const by = await store.usernameOf(gameId, userId);
    if (by === null) {
      return refused(NO_ACCESS);
    }
    const seq = await store.acceptedSeq(gameId, change.id);
    if (seq !== null) {
      return accepted(seq);
    }
    const result = applyChange(await loaded(gameId, game), change);
    if (!result.ok) {
      return refused(result.refusal);
    }
    const state = sharedState(result.history);
    const step: Step = { seq: result.history.seq, change, by, hash: hashState(state) };
    await store.storeStep(gameId, { step, userId, state });
    game.history = result.history;
    for (const listener of game.listeners) {
      listener(step);
    }
    return accepted(step.seq);
  };

  // req: online.reconnect
  const follow = (gameId: string, userId: string, listener: StepListener, after?: number) =>
    inQueue(gameId, async (game): Promise<FollowAnswer> => {
      if ((await store.usernameOf(gameId, userId)) === null) {
        return { ok: false, refusal: NO_ACCESS };
      }
      const history = await loaded(gameId, game);
      const missed =
        after === undefined ? null : await store.stepsBetween(gameId, after, history.seq);
      game.listeners.add(listener);
      const stop = () => {
        game.listeners.delete(listener);
        dropIfIdle(gameId, game);
      };
      return { ok: true, history, missed, stop };
    });

  return {
    follow,
    send: (gameId, userId, change) =>
      inQueue(gameId, (game) => apply(game, gameId, userId, change)),
    isLoaded: (gameId) => games.has(gameId),
  };
}

function newLiveGame(): LiveGame {
  return { history: null, listeners: new Set(), queue: Promise.resolve(), waiting: 0 };
}

function accepted(seq: number): SendAnswer {
  return { type: "accepted", seq };
}

function refused(refusal: Refusal | typeof NO_ACCESS): SendAnswer {
  return { type: "refused", refusal };
}

function ignore(): void {}
