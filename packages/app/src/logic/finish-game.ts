import {
  ALREADY_FINISHED_MESSAGE,
  type FinishChoice,
  PLAYERS_CHANGED_MESSAGE,
  resultError,
} from "@wargaming/core/model/game-result.ts";
import { MIN_ONLINE_SEATS } from "@wargaming/core/model/lobby.ts";
import { FAILED_MESSAGE } from "./form.ts";

export const FINISH_TITLE = "Finish game";
export const FINISH_EXPLAINED = "Choose the result. The game finishes at once for every player.";
export const RESULT_GROUP = "Result";
export const WINNERS_GROUP = "Winners";

/** A result the dialog offers: `winner:<position>` with two players, `win` with more, then `drawn` and `none`. */
export type FinishOption = { value: string; label: string };

/** What is chosen in the dialog: the option, and the ticked winners, which "Win" keeps while another is chosen. */
export type FinishDraft = { option: string | null; ticked: readonly string[] };

export const EMPTY_DRAFT: FinishDraft = { option: null, ticked: [] };

const WIN = "win";
const WINNER_PREFIX = "winner:";
const LAST_OPTIONS: FinishOption[] = [
  { value: "drawn", label: "Draw" },
  { value: "none", label: "No result" },
];

// req: result.finish
/** Whether a game's player is offered "Finish game…": it needs two or more players. */
export function canOfferFinish(players: readonly string[]): boolean {
  return players.length >= MIN_ONLINE_SEATS;
}

// req: result.choices
/** With two players, "<username> won" for each in the order they joined; with more, "Win". Then "Draw" and "No result". */
export function finishOptionsOf(players: readonly string[]): FinishOption[] {
  const wins =
    players.length === 2
      ? players.map((player, position) => ({
          value: `${WINNER_PREFIX}${position}`,
          label: `${player} won`,
        }))
      : [{ value: WIN, label: "Win" }];
  return [...wins, ...LAST_OPTIONS];
}

// req: result.choices
/** Whether the winners' checkboxes show: only under "Win". */
export function showsWinners(draft: FinishDraft): boolean {
  return draft.option === WIN;
}

// req: result.choices
export function tickWinner(
  draft: FinishDraft,
  { player, ticked }: { player: string; ticked: boolean },
): FinishDraft {
  const others = draft.ticked.filter((one) => one !== player);
  return { ...draft, ticked: ticked ? [...others, player] : others };
}

// req: result.choices
/** The result `draft` sends, with winners in the order they joined; null while nothing is chosen. */
export function choiceOf(players: readonly string[], draft: FinishDraft): FinishChoice | null {
  const { option } = draft;
  if (option === "drawn" || option === "none") {
    return { type: option };
  }
  if (option === WIN) {
    return { type: "won", winners: players.filter((player) => draft.ticked.includes(player)) };
  }
  const winner = option?.startsWith(WINNER_PREFIX)
    ? players[Number(option.slice(WINNER_PREFIX.length))]
    : undefined;
  return winner === undefined ? null : { type: "won", winners: [winner] };
}

// req: result.finish
// req: result.choices
/** "Finish" is enabled once a result is chosen that the server accepts: with "Win", at least one and not all ticked. */
export function canFinish(players: readonly string[], draft: FinishDraft): boolean {
  const choice = choiceOf(players, draft);
  return choice !== null && resultError(players, choice) === null;
}

/** What the server answers to "Finish". */
export type FinishAnswer =
  "finished" | "players-changed" | "already-finished" | "invalid" | "not-a-player";

// req: result.server
/**
 * The message the dialog keeps showing, or null when it closes and the page shows the game as it now is: finished,
 * or seen by someone who is no longer in it.
 */
export function finishMessageOf(answer: FinishAnswer | undefined): string | null {
  switch (answer) {
    case "players-changed":
      return PLAYERS_CHANGED_MESSAGE;
    case "already-finished":
      return ALREADY_FINISHED_MESSAGE;
    case "invalid":
      return FAILED_MESSAGE;
    default:
      return null;
  }
}
