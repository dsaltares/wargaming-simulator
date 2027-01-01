import type { SendAnswer, TableConnection } from "./table-connection.ts";

export const OPENING_TABLE = "Opening the table…";
const LIVE_PATH = "/api/live";

/** Why the server won't let a table follow its game: no session, or no seat in the game. */
export type Denial = "signed-out" | "not-a-player";

/** Makes a game's connection; `denied` hears when the server refuses the player its table. */
export type OpenTable = (gameId: string, denied: (denial: Denial) => void) => TableConnection;

/** The game's page as far as the table cares: still unknown, not there, or whether one plays in it. */
export type GameAccess = { role: "player" | "visitor" } | null | undefined;

// req: online.open
export function tablePathOf(gameId: string): string {
  return `/games/${encodeURIComponent(gameId)}/table`;
}

// req: online.open
export function gamePathOf(gameId: string): string {
  return `/games/${encodeURIComponent(gameId)}`;
}

// req: online.open
/** The table opens for the game's players; anyone else, and a game that doesn't exist, go to its page. */
export function tableAccessOf(game: GameAccess): "opening" | "table" | "game-page" {
  if (game === undefined) {
    return "opening";
  }
  return game?.role === "player" ? "table" : "game-page";
}

// req: online.access
/** What a refused follow or send says, by its tRPC error code; anything else is a connection that failed. */
export function denialOf(error: unknown): Denial | null {
  const code = codeOf(error);
  if (code === "UNAUTHORIZED") {
    return "signed-out";
  }
  return code === "FORBIDDEN" ? "not-a-player" : null;
}

// req: online.access
/** The server answers `no-access` to the changes of someone who is no longer in the game. */
export function denialOfAnswers(answers: readonly SendAnswer[]): Denial | null {
  const noAccess = answers.some(
    (answer) => answer.type === "refused" && answer.refusal === "no-access",
  );
  return noAccess ? "not-a-player" : null;
}

function codeOf(error: unknown): unknown {
  if (typeof error !== "object" || error === null || !("data" in error)) {
    return undefined;
  }
  const { data } = error;
  return typeof data === "object" && data !== null && "code" in data ? data.code : undefined;
}

// req: online.open
/** The game is asked for again until it answers, except without a session, which signing in fixes. */
export function retriesOpening(error: unknown): boolean {
  return denialOf(error) !== "signed-out";
}

// req: online.access
/** The WebSocket's address on the page's own host, which the server checks as the page's origin. */
export function liveUrlOf(page: { protocol: string; host: string }): string {
  const scheme = page.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${page.host}${LIVE_PATH}`;
}
