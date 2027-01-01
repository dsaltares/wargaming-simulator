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
import type { SeatedPlayer, TableStore } from "./table-store.ts";

/** A player of the game, in the order they joined, and whether any of their connections follows it. */
export type PlayerPresence = { username: string; connected: boolean };

/** Why a follower may no longer see the table: they left the game, or have no session or account. */
export type CloseReason = "left" | "signed-out";

/** A connection following a game's table. */
export type Follower = {
  userId: string;
  /** Whether the session the connection was opened with still holds for `userId`. */
  isSignedIn: () => Promise<boolean>;
  onStep: (step: Step) => void;
  onPlayers: (players: PlayerPresence[]) => void;
  /** The follower was dropped: nothing more is sent to it. */
  onClose: (reason: CloseReason) => void;
};

/** `no-access`: there is no such game, or the user isn't one of its players with a username. */
export type SendAnswer =
  { type: "accepted"; seq: number } | { type: "refused"; refusal: Refusal | "no-access" };

/** `missed`: the steps after the `after` given to `follow`, or null if the table can't go on from it. */
export type FollowAnswer =
  | { ok: true; history: SharedHistory; missed: Step[] | null; stop: () => void }
  | { ok: false; refusal: "no-access" };

export type LiveGames = {
  /** Sends the follower the game's steps and players, from the history it returns on, until `stop`. */
  follow: (gameId: string, follower: Follower, after?: number) => Promise<FollowAnswer>;
  send: (gameId: string, userId: string, change: Change) => Promise<SendAnswer>;
  /** Someone joined or left the game, or it was deleted: reads its players again. Never rejects. */
  playersChanged: (gameId: string) => Promise<void>;
  /** Checks the session, the username and the seat of every follower. Never rejects. */
  recheck: () => Promise<void>;
  /** Whether the game is in memory. */
  isLoaded: (gameId: string) => boolean;
  /** Stops checking followers. */
  close: () => void;
};

export type LiveGamesOptions = {
  store: TableStore;
  logError: (message: string) => void;
  /** How often every follower is checked again; once a minute by default. */
  recheckMs?: number;
};

type LiveGame = {
  history: SharedHistory | null;
  players: SeatedPlayer[];
  followers: Set<Follower>;
  /** The players last sent, as text, to tell a change. */
  presence: string;
  queue: Promise<void>;
  waiting: number;
};

const NO_ACCESS = "no-access";
const RECHECK_MS = 60_000;

type Dependencies = Pick<LiveGamesOptions, "store" | "logError">;

// req: online.order
// req: online.presence
/** The open games, each loaded for its first follower and dropped after its last, with its changes in one queue. */
export function createLiveGames({
  store,
  logError,
  recheckMs = RECHECK_MS,
}: LiveGamesOptions): LiveGames {
  const deps = { store, logError };
  const queues = createQueues(recheckMs, () => void recheck());
  const { games, inQueue } = queues;

  // req: online.access
  // req: online.presence
  const playersChanged = async (gameId: string) => {
    if (!games.has(gameId)) {
      return;
    }
    await inQueue(gameId, async (game) => {
      await reseat(game, await store.playersOf(gameId), "every-session");
    }).catch((error: unknown) => {
      logError(`The players of game ${gameId} can't be read: ${errorMessage(error)}`);
    });
  };

  // req: online.access
  const recheck = async () => {
    await Promise.all([...games.keys()].map(playersChanged));
  };

  return {
    follow: (gameId, follower, after) =>
      inQueue(gameId, (game) => {
        const stop = () => queues.dropIfIdle(gameId, game);
        return followIn(deps, { gameId, game, stop }, follower, after);
      }),
    send: (gameId, userId, change) =>
      inQueue(gameId, (game) => applyIn(deps, { gameId, game }, userId, change)),
    playersChanged,
    recheck,
    isLoaded: (gameId) => games.has(gameId),
    close: queues.close,
  };
}

type Queues = {
  games: Map<string, LiveGame>;
  /** Runs `task` after the game's earlier ones, loading the game into memory if needed. */
  inQueue: <T>(gameId: string, task: (game: LiveGame) => Promise<T>) => Promise<T>;
  dropIfIdle: (gameId: string, game: LiveGame) => void;
  close: () => void;
};

// req: online.order
/** The games in memory, and a timer for `recheck` that runs only while there is one. */
function createQueues(recheckMs: number, recheck: () => void): Queues {
  const games = new Map<string, LiveGame>();
  let timer: ReturnType<typeof setInterval> | undefined;
  const close = () => {
    clearInterval(timer);
    timer = undefined;
  };

  const dropIfIdle = (gameId: string, game: LiveGame) => {
    if (game.waiting === 0 && game.followers.size === 0 && games.get(gameId) === game) {
      games.delete(gameId);
      if (games.size === 0) {
        close();
      }
    }
  };

  const inQueue = <T>(gameId: string, task: (game: LiveGame) => Promise<T>): Promise<T> => {
    const game = games.get(gameId) ?? newLiveGame();
    games.set(gameId, game);
    timer ??= setInterval(recheck, recheckMs);
    game.waiting += 1;
    const done = game.queue.then(() => task(game));
    game.queue = done.then(ignore, ignore);
    return done.finally(() => {
      game.waiting -= 1;
      dropIfIdle(gameId, game);
    });
  };

  return { games, inQueue, dropIfIdle, close };
}

/** A game, inside its queue. */
type Queued = { gameId: string; game: LiveGame };

// req: online.start
// req: online.persist
async function loaded(
  { store, logError }: Dependencies,
  gameId: string,
  game: LiveGame,
): Promise<SharedHistory> {
  if (game.history !== null) {
    return game.history;
  }
  try {
    const history = await store.openTable(gameId);
    if (history === null) {
      throw new Error("There is no such game");
    }
    game.history = history;
    game.players = await store.playersOf(gameId);
    return history;
  } catch (error) {
    logError(`The table of game ${gameId} can't be opened: ${errorMessage(error)}`);
    throw error;
  }
}

// req: online.once
// req: online.persist
// req: online.access
async function applyIn(
  deps: Dependencies,
  { gameId, game }: Queued,
  userId: string,
  change: Change,
): Promise<SendAnswer> {
  const { store } = deps;
  const by = await store.usernameOf(gameId, userId);
  if (by === null) {
    return refused(NO_ACCESS);
  }
  const seq = await store.acceptedSeq(gameId, change.id);
  if (seq !== null) {
    return accepted(seq);
  }
  const result = applyChange(await loaded(deps, gameId, game), change);
  if (!result.ok) {
    return refused(result.refusal);
  }
  const state = sharedState(result.history);
  const step: Step = { seq: result.history.seq, change, by, hash: hashState(state) };
  await store.storeStep(gameId, { step, userId, state });
  game.history = result.history;
  // The players are read after the step is stored: whoever left before then is dropped before it is sent.
  await reseat(game, await store.playersOf(gameId), "unseated-only");
  for (const follower of game.followers) {
    follower.onStep(step);
  }
  return accepted(step.seq);
}

type Followed = Queued & { stop: () => void };

// req: online.reconnect
// req: online.presence
async function followIn(
  deps: Dependencies,
  { gameId, game, stop }: Followed,
  follower: Follower,
  after: number | undefined,
): Promise<FollowAnswer> {
  const { store } = deps;
  if ((await store.usernameOf(gameId, follower.userId)) === null) {
    return { ok: false, refusal: NO_ACCESS };
  }
  const history = await loaded(deps, gameId, game);
  const missed = after === undefined ? null : await store.stepsBetween(gameId, after, history.seq);
  game.followers.add(follower);
  announce(game, follower);
  const unfollow = () => {
    if (game.followers.delete(follower)) {
      announce(game);
    }
    stop();
  };
  return { ok: true, history, missed, stop: unfollow };
}

/** Whose sessions `reseat` reads: every follower's, or only those who lost their seat. */
type SessionCheck = "every-session" | "unseated-only";

// req: online.access
// req: online.presence
/** Drops the followers who may no longer see the table, then tells the others who is connected. */
async function reseat(game: LiveGame, players: SeatedPlayer[], check: SessionCheck) {
  game.players = players;
  const seated = new Set(players.map(({ userId }) => userId));
  const followers = [...game.followers];
  const reasons = await Promise.all(
    followers.map((follower) => reasonToDrop(follower, seated, check)),
  );
  followers.forEach((follower, index) => {
    const reason = reasons[index];
    if (reason !== null && reason !== undefined && game.followers.delete(follower)) {
      follower.onClose(reason);
    }
  });
  announce(game);
}

// req: online.access
async function reasonToDrop(
  follower: Follower,
  seated: Set<string>,
  check: SessionCheck,
): Promise<CloseReason | null> {
  const isSeated = seated.has(follower.userId);
  if ((check === "every-session" || !isSeated) && !(await follower.isSignedIn())) {
    return "signed-out";
  }
  return isSeated ? null : "left";
}

// req: online.presence
/** Sends the players to every follower if they changed since last sent, or else only to `newcomer`. */
function announce(game: LiveGame, newcomer?: Follower): void {
  const presence = presenceOf(game);
  const text = presence.map(({ username, connected }) => `${connected} ${username}`).join("\n");
  const changed = text !== game.presence;
  game.presence = text;
  if (changed) {
    for (const follower of game.followers) {
      follower.onPlayers(presence);
    }
  } else {
    newcomer?.onPlayers(presence);
  }
}

// req: online.presence
/** A player is connected while any of their connections follows the game. */
function presenceOf(game: LiveGame): PlayerPresence[] {
  const connected = new Set([...game.followers].map(({ userId }) => userId));
  return game.players.map(({ userId, username }) => ({
    username,
    connected: connected.has(userId),
  }));
}

function newLiveGame(): LiveGame {
  return {
    history: null,
    players: [],
    followers: new Set(),
    presence: "",
    queue: Promise.resolve(),
    waiting: 0,
  };
}

function accepted(seq: number): SendAnswer {
  return { type: "accepted", seq };
}

function refused(refusal: Refusal | typeof NO_ACCESS): SendAnswer {
  return { type: "refused", refusal };
}

function ignore(): void {}
