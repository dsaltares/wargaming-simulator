import type { Scene } from "three";

let current: Scene | null = null;

/**
 * The mounted 3D scene, or null when no view is mounted. The one way tests and the test bridge
 * reach the scene graph: they look objects up by name (`table`, `stand:<id>`).
 */
export function getScene(): Scene | null {
  return current;
}

/** Called by the view when its scene mounts (the scene) and unmounts (null). */
export function setScene(scene: Scene | null): void {
  current = scene;
}
