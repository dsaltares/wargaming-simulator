import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { tokenRow } from "#/logic/token-row.ts";
import { groundPose, placeAt } from "./ground-pose.ts";
import type { NamedObjects } from "./named-objects.ts";
import { tokenDiscName } from "./token-layer.tsx";

// req: token.discs-draw
/**
 * Places the discs of every unit holding a previewed stand where the previewed stands put them;
 * the unit's other stands stay where the game has them. Returns whether any disc moved.
 */
export function drawTokenRows(
  objects: NamedObjects,
  game: GameState,
  previewed: readonly Stand[],
): boolean {
  const byId = new Map(previewed.map((stand) => [stand.id, stand]));
  const stands = game.stands.map((stand) => byId.get(stand.id) ?? stand);
  let changed = false;
  for (const unit of game.units) {
    if (!unit.standIds.some((id) => byId.has(id))) {
      continue;
    }
    for (const disc of tokenRow(unit, stands)) {
      const object = objects.get(tokenDiscName(unit.id, disc.kind));
      if (object !== undefined) {
        changed = placeAt(object, groundPose(game.terrain, disc, disc.facing)) || changed;
      }
    }
  }
  return changed;
}
