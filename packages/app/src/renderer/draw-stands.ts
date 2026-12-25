import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { Scene } from "three";
import { groundPose, placeAt } from "./ground-pose.ts";
import { namedObjects } from "./named-objects.ts";
import { DRAWN_PARTS } from "./stand-mesh.tsx";
import { drawTokenRows } from "./token-preview.ts";

// req: drag.move, rotate.drag, wheel.swing, select.highlight, ground.stands, token.discs-draw
/**
 * Draws the stands where they are given, with their units' discs; returns whether any moved.
 * The outlines are the stand group's siblings, so they are moved and turned along with it.
 */
export function drawStands(scene: Scene, game: GameState, stands: readonly Stand[]): boolean {
  const objects = namedObjects(scene);
  let changed = false;
  for (const stand of stands) {
    for (const { prefix, lift } of DRAWN_PARTS) {
      const object = objects.get(`${prefix}${stand.id}`);
      if (object !== undefined) {
        const pose = groundPose(game.terrain, stand.position, stand.facing, lift);
        changed = placeAt(object, pose) || changed;
      }
    }
  }
  return drawTokenRows(objects, game, stands) || changed;
}
