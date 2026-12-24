import type { Player } from "@wargaming/core/model/players.ts";

// req: battle.edges
/** `a` is the far player, `b` the near one. */
export type Side = "a" | "b";
export const SIDES: readonly Side[] = ["a", "b"];

export type Edge = "far" | "near";
export const SIDE_EDGES: Record<Side, Edge> = { a: "far", b: "near" };

export type SideNames = Record<Side, string>;

// req: battle.edges
/** The game's first player is the far one and the second the near one, whatever their seats. */
export function sidePlayers(players: readonly Player[]): Record<Side, Player> | null {
  const [a, b] = players;
  return a === undefined || b === undefined ? null : { a, b };
}

// req: battle.edges
export function sideNames(players: readonly Player[]): SideNames | null {
  const sides = sidePlayers(players);
  return sides === null ? null : { a: sides.a.name, b: sides.b.name };
}

// req: battle.edges
/** "Ann (far edge)". */
export function edgeLabel(names: SideNames, side: Side): string {
  return `${names[side]} (${SIDE_EDGES[side]} edge)`;
}
