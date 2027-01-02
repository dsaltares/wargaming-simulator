import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import type { GameId } from "@wargaming/core/model/game-id.ts";
import {
  choiceOutcome,
  type FinishInput,
  FinishInputSchema,
  type GameResult,
  type PastCursor,
  PastInputSchema,
  ReopenInputSchema,
  resultError,
  resultPlayers,
} from "@wargaming/core/model/game-result.ts";
import {
  CreateGameInputSchema,
  GAME_LIMIT_MESSAGE,
  GameInputSchema,
  gameName,
  JoinInputSchema,
  LeaveInputSchema,
  MAX_GAMES_PER_PLAYER,
} from "@wargaming/core/model/lobby.ts";
import {
  USERNAME_RULES_MESSAGE,
  USERNAME_TAKEN_MESSAGE,
  UsernameSchema,
  WRONG_USERNAME_MESSAGE,
} from "@wargaming/core/model/username.ts";
import { z } from "zod";
import type { OpenTable } from "#/logic/table-access.ts";
import type { ApiClients } from "#/pages/api-provider.tsx";
import { createAppAuthClient } from "#/pages/auth-client.ts";
import {
  createAppTrpcClient,
  type GameSummary,
  type GameView,
  type JoinResult,
  type Lobby,
} from "#/pages/trpc-client.ts";

export type FakeAccount = {
  email: string;
  password: string;
  /** False for an account made with Google that has no password yet; it has one unless a test says otherwise. */
  hasPassword?: boolean;
  username: string | null;
  /** Whether Google is connected; it isn't unless a test says so. */
  google?: boolean;
  /** Whether the address is confirmed; it is unless a test says otherwise. */
  confirmed?: boolean;
};

/** An online game on the fake server. */
export type FakeGame = {
  id: string;
  game: GameId;
  /** Null for a game called after its first player. */
  name: string | null;
  seats: number;
  /** Usernames, in the order they joined. */
  players: string[];
  /** Set for a private game. */
  password?: string;
  inviteToken?: string;
  /** Set for a game with a result: only its players see it, and it leaves the lists and the limit. */
  result?: GameResult;
};

/** An email the fake server sent, to whom and about what. */
export type FakeEmail = { to: string; subject: string };

export type FakeApiOptions = {
  accounts?: FakeAccount[];
  /** The address of the account this browser starts signed in to. */
  signedInAs?: string;
  /** Requests fail as if the server couldn't be reached: all of them, or only those listed. */
  down?: boolean | string[];
  /**
   * Requests get no answer until `release()`, or until the client gives up: all of them, or only
   * those listed, such as `GET /api/trpc/lobby.list`.
   */
  held?: boolean | string[];
  timeoutMs?: number;
  /** Requests, such as `POST /api/auth/sign-up/email`, that the server refuses with the given status. */
  refusals?: Record<string, number>;
  /** Reset tokens that still work, each with the address of its account. */
  resetTokens?: Record<string, string>;
  /** The online games, oldest first. */
  games?: FakeGame[];
  /** How shared tables connect; over a real WebSocket when omitted. */
  openTable?: OpenTable;
  /** Whether the server offers Google sign-in; it doesn't unless a test says so. */
  google?: boolean;
};

/** The server's accounts API as browser tests of the pages see it, recording every request. */
export type FakeApi = {
  clients: ApiClients;
  /** Each request's method and path, such as `POST /api/auth/sign-in/email`. */
  requests: string[];
  /** Each request's whole URL, and its body. */
  outgoing: { url: string; body: string }[];
  signedInAs: () => string | null;
  /** The emails the server sent, in order. */
  emails: FakeEmail[];
  /** The accounts, including those created by signing up. */
  accounts: FakeAccount[];
  /** The online games, oldest first. */
  games: FakeGame[];
  /** The addresses at other sites the page left for, in order. */
  opened: string[];
  release: () => void;
  /** From now on these requests get no answer until `release()`. */
  hold: (requests: string[]) => void;
  /** From now on every request fails as if the server couldn't be reached. */
  goDown: () => void;
  /** How many requests are still waiting for an answer. */
  unanswered: () => number;
  /** The server answers again. */
  goUp: () => void;
  /** The server forgets the session, as when it expires. */
  endSession: () => void;
};

const SignInBodySchema = z.object({ email: z.string(), password: z.string() });
const EmailBodySchema = z.object({ email: z.string() });
const UsernameBodySchema = z.object({ username: z.string() });

const ResetBodySchema = z.object({ token: z.string(), newPassword: z.string() });

const CONFIRM_SUBJECT = "Confirm your email address";
const AnySchema = z.unknown();

const FAR_FUTURE = "2099-01-01T00:00:00.000Z";
/** Where the server sends a Google sign-in. */
export const GOOGLE_PAGE = "https://accounts.google.com/o/oauth2/v2/auth";

function json(status: number, body: unknown): Response {
  return new Response(encodeJson(AnySchema, body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A tRPC error as the server's fetch adapter answers it. */
function trpcError(status: number, code: string, message: string): Response {
  return json(status, { error: { message, code: -32000, data: { code, httpStatus: status } } });
}

function sessionBody(account: FakeAccount) {
  const user = {
    id: `user-${account.email}`,
    email: account.email,
    emailVerified: true,
    name: "",
    image: null,
    username: account.username,
    createdAt: FAR_FUTURE,
    updatedAt: FAR_FUTURE,
  };
  const session = {
    id: `session-${account.email}`,
    userId: user.id,
    token: "token",
    expiresAt: FAR_FUTURE,
    createdAt: FAR_FUTURE,
    updatedAt: FAR_FUTURE,
  };
  return { session, user };
}

function signInMethodsOf(account: FakeAccount) {
  return { password: account.hasPassword !== false, google: account.google === true };
}

const OPEN_GAMES_LIMIT = 100;

function summaryOf(game: FakeGame): GameSummary {
  return {
    id: game.id,
    game: game.game,
    name: gameName(game.name, game.players[0] ?? ""),
    seats: game.seats,
    players: [...game.players],
    isPrivate: game.password !== undefined,
  };
}

// The real server orders "My games" by when the player joined; the fake takes the newest game first for both.
function lobbyOf(games: FakeGame[], username: string): Lobby {
  const unfinished = games.filter((game) => game.result === undefined).reverse();
  const isIn = (game: FakeGame) => game.players.includes(username);
  return {
    myGames: unfinished.filter(isIn).map(summaryOf),
    openGames: unfinished
      .filter((game) => !isIn(game) && game.players.length < game.seats)
      .slice(0, OPEN_GAMES_LIMIT)
      .map(summaryOf),
  };
}

const PAST_GAMES_PAGE = 50;

type FinishedGame = FakeGame & { result: GameResult };

const keyOf = (game: FinishedGame): PastCursor => ({
  finishedAt: game.result.finishedAt,
  id: game.id,
});

/** Negative when `a` comes first: the one finished later, and then the greater ID, as the server orders them. */
function latestFirst(a: PastCursor, b: PastCursor): number {
  if (a.finishedAt !== b.finishedAt) {
    return a.finishedAt > b.finishedAt ? -1 : 1;
  }
  if (a.id === b.id) {
    return 0;
  }
  return a.id > b.id ? -1 : 1;
}

// req: past.list
/** The player's finished games, 50 at a time after `cursor`, as the server's `past` answers. */
function pastOf(games: FakeGame[], username: string, cursor: PastCursor | null) {
  const finished = games
    .filter((game): game is FinishedGame => game.result !== undefined)
    .filter((game) => game.players.includes(username))
    .filter((game) => cursor === null || latestFirst(keyOf(game), cursor) > 0)
    .sort((a, b) => latestFirst(keyOf(a), keyOf(b)));
  const page = finished.slice(0, PAST_GAMES_PAGE);
  const last = page.at(-1);
  return {
    games: page.map((game) => ({
      id: game.id,
      game: game.game,
      name: gameName(game.name, game.players[0] ?? ""),
      result: game.result,
    })),
    nextCursor:
      finished.length > PAST_GAMES_PAGE && last
        ? { finishedAt: last.result.finishedAt, id: last.id }
        : null,
  };
}

function inviteTokenOf(game: FakeGame): string {
  return game.inviteToken ?? `invite-${game.id}`;
}

function gameViewOf(game: FakeGame, username: string, invite: string | undefined): GameView {
  const summary = summaryOf(game);
  const inviteToken = inviteTokenOf(game);
  // req: result.page
  if (game.players.includes(username) && game.result !== undefined) {
    const { id, name } = summary;
    const keptByOthers = game.players.length > 1;
    return { role: "player", id, game: game.game, name, result: game.result, keptByOthers };
  }
  if (game.players.includes(username)) {
    return { role: "player", ...summary, inviteToken };
  }
  // req: result.private
  if (game.result !== undefined) {
    return { role: "visitor", finished: true };
  }
  return {
    role: "visitor",
    ...summary,
    needsPassword: summary.isPrivate && invite !== inviteToken,
  };
}

type FinishAnswer = {
  result: "finished" | "players-changed" | "already-finished" | "invalid" | "not-a-player";
};

// req: result.server
/** Records the result if the players are still those the dialog showed, as the server's `finish` does. */
function finishFakeGame(games: FakeGame[], input: FinishInput, username: string): FinishAnswer {
  const game = games.find((candidate) => candidate.id === input.id);
  if (game === undefined || !game.players.includes(username)) {
    return { result: "not-a-player" };
  }
  if (game.result !== undefined) {
    return { result: "already-finished" };
  }
  const same =
    game.players.length === input.players.length &&
    game.players.every((player, index) => player === input.players[index]);
  if (!same) {
    return { result: "players-changed" };
  }
  if (resultError(game.players, input.result) !== null) {
    return { result: "invalid" };
  }
  game.result = {
    outcome: choiceOutcome(input.result),
    players: resultPlayers(game.players, input.result, username),
    finishedBy: username,
    finishedAt: new Date().toISOString(),
  };
  return { result: "finished" };
}

type ReopenAnswer = { result: "reopened" | "too-many-games" | "not-finished" | "not-a-player" };

// req: result.reopen
/** Clears the result unless one of its players is in too many games, as the server's `reopen` does. */
function reopenFakeGame(games: FakeGame[], id: string, username: string): ReopenAnswer {
  const game = games.find((candidate) => candidate.id === id);
  if (game === undefined || !game.players.includes(username)) {
    return { result: "not-a-player" };
  }
  if (game.result === undefined) {
    return { result: "not-finished" };
  }
  if (game.players.some((player) => isInTooManyGames(games, player))) {
    return { result: "too-many-games" };
  }
  delete game.result;
  return { result: "reopened" };
}

/** Frees the player's seat; a game with nobody left is deleted, as on the server. */
function leaveFakeGame(games: FakeGame[], id: string, username: string): void {
  const game = games.find((candidate) => candidate.id === id);
  if (game === undefined) {
    return;
  }
  game.players = game.players.filter((player) => player !== username);
  if (game.players.length === 0) {
    games.splice(games.indexOf(game), 1);
  }
}

// req: lobby.limit
function isInTooManyGames(games: FakeGame[], username: string): boolean {
  const unfinished = games.filter(
    (game) => game.result === undefined && game.players.includes(username),
  );
  return unfinished.length >= MAX_GAMES_PER_PLAYER;
}

/** Creates the game with its creator as its only player, unless they are in too many games. */
function createFakeGame(games: FakeGame[], body: string, username: string): Response {
  const sent = decodeJson(AnySchema, body);
  const input = CreateGameInputSchema.safeParse(sent.ok ? sent.value : undefined);
  if (!input.success) {
    return trpcError(400, "BAD_REQUEST", "BAD_REQUEST");
  }
  if (isInTooManyGames(games, username)) {
    return trpcError(409, "CONFLICT", GAME_LIMIT_MESSAGE);
  }
  const { name, password, ...created } = input.data;
  const id = crypto.randomUUID();
  games.push({
    id,
    ...created,
    name: name || null,
    players: [username],
    ...(password !== undefined && { password }),
  });
  return json(200, { result: { data: { id } } });
}

const GUESSES_PER_GAME = 5;

type JoinAnswer = { result: JoinResult };
type JoinAttempt = { id: string; password?: string | undefined; invite?: string | undefined };

/** Counts each player's wrong guesses at each game's password, as the server's limit does in production. */
function createGuesses() {
  const wrong = new Map<string, number>();
  return {
    /** Null when `password` is the game's; "too-many-attempts", without comparing, once no guesses are left. */
    check: (username: string, game: FakeGame, password: string): JoinResult | null => {
      const key = `${username} ${game.id}`;
      const count = wrong.get(key) ?? 0;
      if (count >= GUESSES_PER_GAME) {
        return "too-many-attempts";
      }
      if (password !== game.password) {
        wrong.set(key, count + 1);
        return "wrong-password";
      }
      return null;
    },
  };
}

type Guesses = ReturnType<typeof createGuesses>;

// req: lobby.join-private
// req: lobby.invite
function admissionOf(game: FakeGame, username: string, attempt: JoinAttempt, guesses: Guesses) {
  if (game.password === undefined || attempt.invite === inviteTokenOf(game)) {
    return null;
  }
  return attempt.password === undefined
    ? "wrong-password"
    : guesses.check(username, game, attempt.password);
}

// req: lobby.join
// req: lobby.limit
/** Adds the player as the game's last one, or says why not, as the server's `join` does. */
function joinFakeGame(
  games: FakeGame[],
  username: string,
  attempt: JoinAttempt,
  guesses: Guesses,
): JoinAnswer {
  const game = games.find((candidate) => candidate.id === attempt.id);
  if (game === undefined) {
    return { result: "not-found" };
  }
  // req: result.private
  if (game.result !== undefined) {
    return { result: "finished" };
  }
  if (game.players.includes(username)) {
    return { result: "joined" };
  }
  const refusal = admissionOf(game, username, attempt, guesses);
  if (refusal !== null) {
    return { result: refusal };
  }
  if (isInTooManyGames(games, username)) {
    return { result: "too-many-games" };
  }
  if (game.players.length >= game.seats) {
    return { result: "full" };
  }
  game.players.push(username);
  return { result: "joined" };
}

/** A tRPC query's input, sent as JSON in the address. */
function queryInput(url: URL): unknown {
  const decoded = decodeJson(AnySchema, url.searchParams.get("input") ?? "");
  return decoded.ok ? decoded.value : undefined;
}

function waitFor(gate: Promise<void>, signal: AbortSignal | null | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
    void gate.then(resolve);
  });
}

export function createFakeApi(options: FakeApiOptions = {}): FakeApi {
  // Copies, since resetting a password or choosing a username changes the account.
  const accounts = (options.accounts ?? []).map((account) => ({ ...account }));
  const resetTokens = new Map(Object.entries(options.resetTokens ?? {}));
  const requests: string[] = [];
  const outgoing: { url: string; body: string }[] = [];
  const emails: FakeEmail[] = [];
  const games = (options.games ?? []).map((game) => ({ ...game, players: [...game.players] }));
  let signedInAs = options.signedInAs ?? null;
  let down = options.down ?? false;
  const isDown = (request: string) => (Array.isArray(down) ? down.includes(request) : down);
  let release = () => {};
  let held = options.held ?? false;
  const isHeld = (request: string) => (Array.isArray(held) ? held.includes(request) : held);
  const closedGate = () =>
    new Promise<void>((resolve) => {
      release = resolve;
    });
  let gate = held ? closedGate() : Promise.resolve();

  const guesses = createGuesses();
  const findAccount = (match: (account: FakeAccount) => boolean) => accounts.find(match);
  // req: lobby.access
  /** Answers for a player with a username, as the lobby's procedures do; otherwise 401 or 403. */
  const asPlayer = (answer: (username: string) => unknown): Response => {
    const player = findAccount(({ email }) => email === signedInAs);
    if (player === undefined) {
      return trpcError(401, "UNAUTHORIZED", "UNAUTHORIZED");
    }
    if (!player.username) {
      return trpcError(403, "FORBIDDEN", "FORBIDDEN");
    }
    return json(200, { result: { data: answer(player.username) } });
  };
  const opened: string[] = [];
  const startAtGoogle = () =>
    options.google
      ? json(200, { url: `${GOOGLE_PAGE}?prompt=select_account&state=fake`, redirect: false })
      : json(404, { code: "NOT_FOUND" });
  const routes: Record<string, (body: string, url: URL) => Response> = {
    "GET /api/trpc/account.signInOptions": () =>
      json(200, { result: { data: { google: options.google ?? false } } }),
    "POST /api/auth/sign-in/social": () => startAtGoogle(),
    "POST /api/auth/link-social": () =>
      findAccount(({ email }) => email === signedInAs) === undefined
        ? json(401, { code: "UNAUTHORIZED" })
        : startAtGoogle(),
    "GET /api/trpc/account.signInMethods": () => {
      const player = findAccount(({ email }) => email === signedInAs);
      return player === undefined
        ? trpcError(401, "UNAUTHORIZED", "UNAUTHORIZED")
        : json(200, { result: { data: signInMethodsOf(player) } });
    },
    // req: account.google-disconnect
    "POST /api/trpc/account.disconnectGoogle": () => {
      const player = findAccount(({ email }) => email === signedInAs);
      if (player === undefined) {
        return trpcError(401, "UNAUTHORIZED", "UNAUTHORIZED");
      }
      if (player.hasPassword === false) {
        return trpcError(400, "BAD_REQUEST", "Set a password first");
      }
      player.google = false;
      return json(200, { result: { data: { disconnected: true } } });
    },
    "GET /api/auth/get-session": () => {
      const account = findAccount(({ email }) => email === signedInAs);
      return json(200, account === undefined ? null : sessionBody(account));
    },
    "POST /api/auth/sign-in/email": (body) => {
      const sent = decodeJson(SignInBodySchema, body);
      const account = sent.ok
        ? findAccount(
            ({ email, password, hasPassword }) =>
              email === sent.value.email &&
              hasPassword !== false &&
              password === sent.value.password,
          )
        : undefined;
      if (account === undefined) {
        return json(401, {
          code: "INVALID_EMAIL_OR_PASSWORD",
          message: "Invalid email or password",
        });
      }
      if (account.confirmed === false) {
        return json(403, { code: "EMAIL_NOT_VERIFIED", message: "Email not verified" });
      }
      signedInAs = account.email;
      return json(200, { redirect: false, token: "token", user: sessionBody(account).user });
    },
    "POST /api/auth/sign-up/email": (body) => {
      const sent = decodeJson(SignInBodySchema, body);
      if (!sent.ok) {
        return json(400, { code: "VALIDATION_ERROR" });
      }
      const { email, password } = sent.value;
      const taken = findAccount((account) => account.email === email) !== undefined;
      if (!taken) {
        accounts.push({ email, password, username: null, confirmed: false });
      }
      emails.push({ to: email, subject: taken ? "You already have an account" : CONFIRM_SUBJECT });
      return json(200, { token: null, user: { email, emailVerified: false } });
    },
    "POST /api/auth/request-password-reset": (body) => {
      const asked = decodeJson(EmailBodySchema, body);
      if (asked.ok && findAccount(({ email }) => email === asked.value.email) !== undefined) {
        emails.push({ to: asked.value.email, subject: "Reset your password" });
      }
      return json(200, {
        status: true,
        message: "If this email exists in our system, check your email for the reset link",
      });
    },
    "POST /api/auth/reset-password": (body) => {
      const reset = decodeJson(ResetBodySchema, body);
      const owner = reset.ok ? resetTokens.get(reset.value.token) : undefined;
      const account = findAccount(({ email }) => email === owner);
      if (!reset.ok || account === undefined) {
        return json(400, { code: "INVALID_TOKEN", message: "Invalid token" });
      }
      resetTokens.delete(reset.value.token);
      account.password = reset.value.newPassword;
      account.hasPassword = true;
      account.confirmed = true;
      if (signedInAs === account.email) {
        signedInAs = null;
      }
      return json(200, { status: true });
    },
    "POST /api/auth/send-verification-email": (body) => {
      const sent = decodeJson(EmailBodySchema, body);
      const account = findAccount(({ email }) => sent.ok && email === sent.value.email);
      if (account?.confirmed === false) {
        emails.push({ to: account.email, subject: CONFIRM_SUBJECT });
      }
      return json(200, { status: true });
    },
    "POST /api/trpc/account.setUsername": (body) => {
      const player = findAccount(({ email }) => email === signedInAs);
      if (player === undefined) {
        return trpcError(401, "UNAUTHORIZED", "UNAUTHORIZED");
      }
      const sent = decodeJson(UsernameBodySchema, body);
      const username = UsernameSchema.safeParse(sent.ok ? sent.value.username : undefined);
      if (!username.success) {
        return trpcError(400, "BAD_REQUEST", USERNAME_RULES_MESSAGE);
      }
      const lowercase = username.data.toLowerCase();
      if (
        accounts.some((other) => other !== player && other.username?.toLowerCase() === lowercase)
      ) {
        return trpcError(409, "CONFLICT", USERNAME_TAKEN_MESSAGE);
      }
      player.username = username.data;
      return json(200, { result: { data: { username: username.data } } });
    },
    "POST /api/trpc/account.delete": (body) => {
      const player = findAccount(({ email }) => email === signedInAs);
      if (player === undefined) {
        return trpcError(401, "UNAUTHORIZED", "UNAUTHORIZED");
      }
      const sent = decodeJson(UsernameBodySchema, body);
      if (!sent.ok || sent.value.username !== player.username) {
        return trpcError(400, "BAD_REQUEST", WRONG_USERNAME_MESSAGE);
      }
      accounts.splice(accounts.indexOf(player), 1);
      signedInAs = null;
      return json(200, { result: { data: { deleted: true } } });
    },
    "GET /api/trpc/lobby.list": () => asPlayer((username) => lobbyOf(games, username)),
    "GET /api/trpc/lobby.past": (_body, url) => {
      const input = PastInputSchema.safeParse(queryInput(url));
      if (!input.success) {
        return trpcError(400, "BAD_REQUEST", "BAD_REQUEST");
      }
      return asPlayer((username) => pastOf(games, username, input.data.cursor ?? null));
    },
    "GET /api/trpc/lobby.game": (_body, url) => {
      const input = GameInputSchema.safeParse(queryInput(url));
      if (!input.success) {
        return trpcError(400, "BAD_REQUEST", "BAD_REQUEST");
      }
      const { id, invite } = input.data;
      const game = games.find((candidate) => candidate.id === id);
      return asPlayer((username) =>
        game === undefined ? null : gameViewOf(game, username, invite),
      );
    },
    // req: lobby.create
    "POST /api/trpc/lobby.create": (body) => {
      const player = findAccount(({ email }) => email === signedInAs);
      if (!player?.username) {
        return asPlayer(() => null);
      }
      return createFakeGame(games, body, player.username);
    },
    "POST /api/trpc/lobby.join": (body) => {
      const sent = decodeJson(AnySchema, body);
      const input = JoinInputSchema.safeParse(sent.ok ? sent.value : undefined);
      if (!input.success) {
        return trpcError(400, "BAD_REQUEST", "BAD_REQUEST");
      }
      return asPlayer((username) => joinFakeGame(games, username, input.data, guesses));
    },
    // req: lobby.leave
    "POST /api/trpc/lobby.leave": (body) => {
      const sent = decodeJson(AnySchema, body);
      const input = LeaveInputSchema.safeParse(sent.ok ? sent.value : undefined);
      if (!input.success) {
        return trpcError(400, "BAD_REQUEST", "BAD_REQUEST");
      }
      return asPlayer((username) => {
        leaveFakeGame(games, input.data.id, username);
        return { left: true };
      });
    },
    // req: result.server
    "POST /api/trpc/lobby.finish": (body) => {
      const sent = decodeJson(AnySchema, body);
      const input = FinishInputSchema.safeParse(sent.ok ? sent.value : undefined);
      if (!input.success) {
        return trpcError(400, "BAD_REQUEST", "BAD_REQUEST");
      }
      return asPlayer((username) => finishFakeGame(games, input.data, username));
    },
    // req: result.reopen
    "POST /api/trpc/lobby.reopen": (body) => {
      const sent = decodeJson(AnySchema, body);
      const input = ReopenInputSchema.safeParse(sent.ok ? sent.value : undefined);
      if (!input.success) {
        return trpcError(400, "BAD_REQUEST", "BAD_REQUEST");
      }
      return asPlayer((username) => reopenFakeGame(games, input.data.id, username));
    },
    "POST /api/auth/sign-out": () => {
      signedInAs = null;
      return json(200, { success: true });
    },
  };

  let unanswered = 0;
  const answerRequest = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const path = url.pathname;
    requests.push(`${request.method} ${path}`);
    if (isDown(`${request.method} ${path}`)) {
      throw new TypeError("Failed to fetch");
    }
    if (isHeld(`${request.method} ${path}`)) {
      await waitFor(gate, init?.signal ?? request.signal);
    }
    const refusal = options.refusals?.[`${request.method} ${path}`];
    if (refusal !== undefined) {
      return json(refusal, { code: "REFUSED" });
    }
    const route = routes[`${request.method} ${path}`];
    const body = await request.text();
    outgoing.push({ url: request.url, body });
    return route === undefined ? json(404, { error: "not-found" }) : route(body, url);
  };
  const fetchFake: typeof fetch = async (input, init) => {
    unanswered += 1;
    try {
      return await answerRequest(input, init);
    } finally {
      unanswered -= 1;
    }
  };

  return {
    clients: {
      auth: createAppAuthClient({ fetch: fetchFake, timeoutMs: options.timeoutMs }),
      trpc: createAppTrpcClient({ fetch: fetchFake, timeoutMs: options.timeoutMs }),
      openTable: options.openTable,
      openAddress: (url) => opened.push(url),
    },
    requests,
    outgoing,
    signedInAs: () => signedInAs,
    emails,
    accounts,
    games,
    opened,
    release: () => release(),
    hold: (toHold) => {
      held = toHold;
      gate = closedGate();
    },
    goDown: () => {
      down = true;
    },
    unanswered: () => unanswered,
    goUp: () => {
      down = false;
    },
    endSession: () => {
      signedInAs = null;
    },
  };
}
