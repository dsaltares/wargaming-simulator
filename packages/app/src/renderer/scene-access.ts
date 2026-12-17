import type { Camera, Scene, WebGLRenderer } from "three";

type View = { scene: Scene; camera: Camera; renderer: WebGLRenderer };

let current: View | null = null;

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

/** The mounted view's renderer, or null when no view is mounted. */
export function getViewRenderer(): WebGLRenderer | null {
  return current?.renderer ?? null;
}

/** Called by the view when its scene mounts (scene, camera, renderer) and unmounts (null). */
export function setScene(view: View | null): void {
  current = view;
}
