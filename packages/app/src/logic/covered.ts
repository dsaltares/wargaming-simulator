import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { coveredStandIds, type LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { type DragState, drawnStand } from "./drag.ts";

// req: loose.cover-outline
/** The game as a stand drag and a loose token drag draw it: the dragged pieces where they are shown. */
export function previewedGame(
  game: GameState,
  drag: DragState,
  loose: readonly LooseToken[],
): GameState {
  if (drag.kind === "idle" && loose.length === 0) {
    return game;
  }
  const stands = game.stands.map((stand) => ({ ...stand, ...drawnStand(drag, stand, game) }));
  const shown = new Map(loose.map((token) => [token.id, token]));
  const looseTokens = game.looseTokens?.map((token) => shown.get(token.id) ?? token);
  return looseTokens === undefined ? { ...game, stands } : { ...game, stands, looseTokens };
}

// req: loose.cover-outline
/** The stands covered in the previewed game. */
export function previewedCovered(
  game: GameState,
  drag: DragState,
  loose: readonly LooseToken[],
): ReadonlySet<EntityId> {
  return coveredStandIds(previewedGame(game, drag, loose));
}

// req: loose.cover-outline
export function sameIds(a: ReadonlySet<EntityId>, b: ReadonlySet<EntityId>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id));
}
