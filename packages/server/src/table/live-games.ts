import { encodeJson } from "@wargaming/core/codec.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import { type GameResult, GameResultSchema } from "@wargaming/core/model/game-result.ts";
import type { Change } from "@wargaming/core/shared/change.ts";
import { type ChangeRequest, changeOf } from "@wargaming/core/shared/change-request.ts";
import type { Preview } from "@wargaming/core/shared/preview.ts";
import {
  applyChange,
  type Refusal,
  type SharedHistory,
  sharedState,
} from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { errorMessage } from "#/error-message.ts";
import { announce, type PlayerPresence } from "./presence.ts";
import {
  dropPreview,
  endPreviews,
  givePreviews,
  type PreviewFollower,
  type Previews,
  sharePreview,
} from "./previews.ts";
import type { SeatedPlayer, TableStore } from "./table-store.ts";

/** Why a follower may no longer see the table: they left the game, or have no session or account. */
export type CloseReason = "left" | "signed-out";

/** A connection following a game's table. */
export type Follower = PreviewFollower & {
  /** Whether the session the connection was opened with still holds for `userId`. */
  isSignedIn: () => Promise<boolean>;
  onStep: (step: Step) => void;
  onPlayers: (players: PlayerPresence[]) => void;
  /** The game's result: at the start, and after each change. `by` is who changed it, or null. */
  onResult: (result: GameResult | null, by: string | null) => void;
  /** The follower was dropped: nothing more is sent to it. */
  onClose: (reason: CloseReason) => void;
};

/**
 * `command`: what an accepted `roll` or `reroll` drew. `no-access`: there is no such game, or the user isn't one of its
 * players with a username. `finished`: the game has a result.
 */
export type SendAnswer =
  | { type: "accepted"; seq: number; command?: Command }
  | { type: "refused"; refusal: Refusal | "no-access" | "finished" };

/** `missed`: the steps after the `after` given to `follow`, or null if the table can't go on from it. */
export type FollowAnswer =
  | { ok: true; history: SharedHistory; missed: Step[] | null; stop: () => void }
  | { ok: false; refusal: "no-access" };

export type LiveGames = {
  /** Sends the follower the game's steps, players and result, from the history it returns on, until `stop`. */
  follow: (gameId: string, follower: Follower, after?: number) => Promise<FollowAnswer>;
  send: (gameId: string, userId: string, request: ChangeRequest) => Promise<SendAnswer>;
  /** Passes the preview of the connection's follower on to the game's other followers, while the game has no result. */
  preview: (gameId: string, connection: object, preview: Preview | null) => void;
  /**
   * Runs `run`, which finishes or reopens the game, in its queue, without loading its table, and then sends the
   * followers the result if it changed. `by` is the user who changes it, or null for the server.
   */
  changeResult: <T>(gameId: string, run: () => Promise<T>, by: string | null) => Promise<T>;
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
  /** Where the dice of `roll` and `reroll` requests are drawn from. */
  random: RandomSource;
  /** How often every follower is checked again; once a minute by default. */
  recheckMs?: number;
};

type LiveGame = {
  history: SharedHistory | null;
  players: SeatedPlayer[];
  followers: Set<Follower>;
  previews: Previews;
  /** The players last sent, as text, to tell a change. */
  presence: string;
  /** The result last sent, as text, to tell a change; undefined before the first follower. */
  result: string | undefined;
  queue: Promise<void>;
  waiting: number;
};

const NO_ACCESS = "no-access";
const FINISHED = "finished";
const RECHECK_MS = 60_000;

type Dependencies = Pick<LiveGamesOptions, "store" | "logError" | "random">;

// req: online.order
// req: online.presence
/** The open games, each loaded for its first follower and dropped after its last, with its changes in one queue. */
export function createLiveGames({
  store,
  logError,
  random,
  recheckMs = RECHECK_MS,
}: LiveGamesOptions): LiveGames {
  const deps = { store, logError, random };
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
    send: (gameId, userId, request) =>
      inQueue(gameId, (game) => applyIn(deps, { gameId, game }, userId, request)),
    // req: live.access
    preview: (gameId, connection, preview) => {
      const game = games.get(gameId);
      if (game !== undefined && !hasResult(game)) {
        sharePreview(game, connection, preview);
      }
    },
    // req: result.server
    // req: result.table
    changeResult: (gameId, run, by) =>
      inQueue(gameId, async (game) => {
        const outcome = await run();
        await sendResult(deps, { gameId, game }, by);
        return outcome;
      }),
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
// req: online.draw
// req: online.reroll
// req: result.table
/**
 * Checks the seat, then the `id`, then whether the game is finished, and only then draws: a resend is answered as
 * before and never drawn again.
 */
async function applyIn(
  deps: Dependencies,
  queued: Queued,
  userId: string,
  request: ChangeRequest,
): Promise<SendAnswer> {
  const { store, random } = deps;
  const { gameId, game } = queued;
  const by = await store.usernameOf(gameId, userId);
  if (by === null) {
    return refused(NO_ACCESS);
  }
  const earlier = await store.acceptedStep(gameId, request.id);
  if (earlier !== null) {
    return accepted(request, earlier.seq, earlier.change);
  }
  if (await store.isFinished(gameId)) {
    return refused(FINISHED);
  }
  const history = await loaded(deps, gameId, game);
  const change = changeOf(sharedState(history), request, random);
  if (!change.ok) {
    return refused(change.refusal);
  }
  const result = applyChange(history, change.change);
  if (!result.ok) {
    return refused(result.refusal);
  }
  const seq = await stored(deps, queued, {
    by,
    userId,
    history: result.history,
    change: change.change,
  });
  return accepted(request, seq, change.change);
}

/** A change that applied, the history it led to, and the player who sent it. */
type Applied = { by: string; userId: string; history: SharedHistory; change: Change };

// req: online.persist
// req: online.draw
/** Sends the step only once it is stored: if storing fails, nobody has seen its dice. */
async function stored(
  { store }: Dependencies,
  { gameId, game }: Queued,
  { by, userId, history, change }: Applied,
): Promise<number> {
  const state = sharedState(history);
  const step: Step = { seq: history.seq, change, by, hash: hashState(state) };
  await store.storeStep(gameId, { step, userId, state });
  game.history = history;
  // The players are read after the step is stored: whoever left before then is dropped before it is sent.
  await reseat(game, await store.playersOf(gameId), "unseated-only");
  for (const follower of game.followers) {
    follower.onStep(step);
  }
  return step.seq;
}

// req: result.live
/**
 * Reads the result only if someone follows the game, and sends it only if it changed. Whoever left before then is
 * dropped first. A failure is logged: the change itself was made.
 */
async function sendResult(
  { store, logError }: Dependencies,
  { gameId, game }: Queued,
  by: string | null,
) {
  if (game.followers.size === 0) {
    return;
  }
  try {
    const result = await store.resultOf(gameId);
    const text = resultText(result);
    if (text === game.result) {
      return;
    }
    const username = by === null ? null : await store.usernameOf(gameId, by);
    await reseat(game, await store.playersOf(gameId), "unseated-only");
    game.result = text;
    if (result !== null) {
      endPreviews(game);
    }
    for (const follower of game.followers) {
      follower.onResult(result, username);
    }
  } catch (error) {
    logError(`The result of game ${gameId} can't be sent: ${errorMessage(error)}`);
  }
}

function resultText(result: GameResult | null): string {
  return encodeJson(GameResultSchema.nullable(), result);
}

// req: live.access
/** Whether the game has a result, as last sent to its followers. */
function hasResult(game: LiveGame): boolean {
  return game.result !== undefined && game.result !== resultText(null);
}

type Followed = Queued & { stop: () => void };

// req: online.reconnect
// req: online.presence
// req: result.live
// req: live.drag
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
  const result = await store.resultOf(gameId);
  game.result = resultText(result);
  if (result !== null) {
    endPreviews(game);
  }
  game.followers.add(follower);
  announce(game, follower);
  follower.onResult(result, null);
  givePreviews(game, follower);
  const unfollow = () => {
    if (game.followers.delete(follower)) {
      dropPreview(game, follower);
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
      dropPreview(game, follower);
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

function newLiveGame(): LiveGame {
  return {
    history: null,
    players: [],
    followers: new Set(),
    previews: new Map(),
    presence: "",
    result: undefined,
    queue: Promise.resolve(),
    waiting: 0,
  };
}

// req: online.draw
/** A drawn request is answered with the command it made, a resend with the one stored. */
function accepted(request: ChangeRequest, seq: number, change: Change | null): SendAnswer {
  const drawn = request.type === "roll" || request.type === "reroll";
  return drawn && change?.type === "command"
    ? { type: "accepted", seq, command: change.command }
    : { type: "accepted", seq };
}

function refused(refusal: Refusal | typeof NO_ACCESS | typeof FINISHED): SendAnswer {
  return { type: "refused", refusal };
}

function ignore(): void {}
