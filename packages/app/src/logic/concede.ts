import type { FinishChoice } from "@wargaming/core/model/game-result.ts";

export const CONCEDE_EXPLAINED = "The game finishes at once for every player.";
export const CONCEDED: FinishChoice = { type: "conceded" };

// req: result.concede
/** Whether a game's player is offered "Concede…": only with exactly two players. */
export function canOfferConcede(players: readonly string[]): boolean {
  return players.length === 2;
}

// req: result.concede
/** "Concede this game? <username> wins.", naming the player of `players` who isn't `me`. */
export function concedeQuestionOf(players: readonly string[], me: string): string {
  const other = players.find((player) => player !== me) ?? "";
  return `Concede this game? ${other} wins.`;
}
