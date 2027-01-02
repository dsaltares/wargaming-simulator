import type { GameResult, ResultPlayer } from "@wargaming/core/model/game-result.ts";

export const DELETED_PLAYER = "Deleted player";

function playerName({ username }: ResultPlayer): string {
  return username ?? DELETED_PLAYER;
}

function list(names: readonly string[]): string {
  if (names.length <= 1) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function wonText(players: readonly ResultPlayer[]): string {
  const winners = list(players.filter(({ won }) => won).map(playerName));
  const conceder = players.find(({ conceded }) => conceded);
  return conceder ? `${winners} won, ${playerName(conceder)} conceded` : `${winners} won`;
}

// req: result.text
/** How `result` reads: winners in the order they joined. */
export function resultText({ outcome, players }: GameResult): string {
  switch (outcome) {
    case "won":
      return wonText(players);
    case "drawn":
      return "Draw";
    case "none":
      return "No result";
    case "abandoned":
      return "Abandoned";
  }
}

// req: result.text
/** The day a game finished, as in "2 January 2027", in `timeZone` or else the browser's. */
export function resultDate(finishedAt: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone }).format(
    new Date(finishedAt),
  );
}
