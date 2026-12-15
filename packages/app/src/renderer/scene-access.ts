import type { Camera, Scene } from "three";

let current: { scene: Scene; camera: Camera } | null = null;

/**
 * The mounted 3D scene, or null when no view is mounted. The one way tests and the test bridge
 * reach the scene graph: they look objects up by name (`table`, `stand:<id>`).
 */
export function getScene(): Scene | null {
  return current?.scene ?? null;
}

/** The mounted view's Three camera, or null when no view is mounted. */
export function getViewCamera(): Camera | null {
  return current?.camera ?? null;
}

/** Called by the view when its scene mounts (scene and camera) and unmounts (null). */
export function setScene(view: { scene: Scene; camera: Camera } | null): void {
  current = view;
}
