import { z } from "zod";
import { MIN_ONLINE_SEATS } from "./lobby.ts";

export const PLAYERS_CHANGED_MESSAGE = "The players have changed. Open this again.";
export const ALREADY_FINISHED_MESSAGE = "This game is already finished.";
export const REOPEN_LIMIT_MESSAGE =
  "A player in this game is already in 20 games, so it can't be reopened.";

// req: result.server
// req: result.choices
/** What a player chooses: winners are usernames, and whoever sends "conceded" is the one who concedes. */
export const FinishChoiceSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("won"), winners: z.array(z.string()) }),
  z.strictObject({ type: z.literal("drawn") }),
  z.strictObject({ type: z.literal("none") }),
  z.strictObject({ type: z.literal("conceded") }),
]);

export type FinishChoice = z.output<typeof FinishChoiceSchema>;

// req: result.server
/** "Finish": `players` are the usernames the dialog showed, in the order they joined. */
export const FinishInputSchema = z.strictObject({
  id: z.string(),
  players: z.array(z.string()),
  result: FinishChoiceSchema,
});

export type FinishInput = z.output<typeof FinishInputSchema>;

export const OUTCOMES = ["won", "drawn", "none", "abandoned"] as const;

/** A player of a finished game; `username` is null once their account is deleted. */
export const ResultPlayerSchema = z.strictObject({
  username: z.string().nullable(),
  won: z.boolean(),
  conceded: z.boolean(),
});

export type ResultPlayer = z.output<typeof ResultPlayerSchema>;

/** A finished game's result, with its players in the order they joined. */
export const GameResultSchema = z.strictObject({
  outcome: z.enum(OUTCOMES),
  players: z.array(ResultPlayerSchema),
  finishedBy: z.string().nullable(),
  finishedAt: z.iso.datetime(),
});

export type GameResult = z.output<typeof GameResultSchema>;

export type ResultError =
  | "too-few-players"
  | "no-winner"
  | "all-won"
  | "repeated-winner"
  | "not-a-player"
  | "not-two-players";

// req: result.server
// req: result.choices
/** Why `choice` can't finish a game of `players`, or null when it can. */
export function resultError(players: readonly string[], choice: FinishChoice): ResultError | null {
  if (players.length < MIN_ONLINE_SEATS) {
    return "too-few-players";
  }
  if (choice.type === "conceded") {
    return players.length === 2 ? null : "not-two-players";
  }
  if (choice.type !== "won") {
    return null;
  }
  return winnersError(players, choice.winners);
}

function winnersError(players: readonly string[], winners: readonly string[]): ResultError | null {
  if (winners.length === 0) {
    return "no-winner";
  }
  if (new Set(winners).size !== winners.length) {
    return "repeated-winner";
  }
  if (winners.some((winner) => !players.includes(winner))) {
    return "not-a-player";
  }
  return winners.length === players.length ? "all-won" : null;
}

// req: result.text
/** The players of a result of `choice`, in the order they joined; `by` is who finished the game. */
export function resultPlayers(
  players: readonly string[],
  choice: FinishChoice,
  by: string,
): ResultPlayer[] {
  return players.map((username) => ({
    username,
    won:
      choice.type === "won"
        ? choice.winners.includes(username)
        : choice.type === "conceded" && username !== by,
    conceded: choice.type === "conceded" && username === by,
  }));
}

/** The outcome stored for `choice`: conceding is a win for the other player. */
export function choiceOutcome(choice: FinishChoice): GameResult["outcome"] {
  return choice.type === "conceded" ? "won" : choice.type;
}

// req: result.reopen
export const ReopenInputSchema = z.strictObject({ id: z.string() });

// req: past.list
/** Where a page of past games goes on from: the last row's `finishedAt` and ID. */
export const PastCursorSchema = z.strictObject({ finishedAt: z.iso.datetime(), id: z.string() });

export type PastCursor = z.output<typeof PastCursorSchema>;

// req: past.list
/** tRPC's infinite queries also send which way they page. */
export const PastInputSchema = z.strictObject({
  cursor: PastCursorSchema.nullish(),
  direction: z.enum(["forward", "backward"]).optional(),
});
